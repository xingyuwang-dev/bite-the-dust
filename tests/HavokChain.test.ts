import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { GameplayScene } from '../src/scenes/GameplayScene'
import { PhysicsWorld } from '../src/physics/PhysicsWorld'
import { simulationStep } from '../src/data/balance'
import { GameFlow } from '../src/core/GameFlow'
import { GameClock, maxFrameDeltaMs } from '../src/core/GameClock'

vi.mock('@babylonjs/havok', async importOriginal => {
  const actual = await importOriginal<typeof import('@babylonjs/havok')>()
  return { default: () => actual.default({ wasmBinary: readFileSync(new URL('../node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm', import.meta.url)) }) }
})

describe('real Havok chain integration', () => {
  it.each([30, 60, 144])('a player kick propagates bike → cars → truck at %i render FPS', async fps => {
    const engine = new NullEngine({ renderWidth: 640, renderHeight: 360, textureSize: 256,
      deterministicLockstep: true, lockstepMaxSteps: 6 })
    vi.spyOn(engine, 'getDeltaTime').mockReturnValue(1000 / fps)
    const game = new GameplayScene(engine)
    const physics = new PhysicsWorld(game.scene)
    try {
      await physics.initialize(game.road, new AbortController().signal)
      game.connectPhysics(physics)
      const meshCount = game.scene.meshes.length
      const materialCount = game.scene.materials.length
      let tick = 0
      game.scene.onBeforeStepObservable.add(() => game.update(simulationStep,
        { moveX: 0, kickLeftPressed: ++tick === 60, kickRightPressed: false }))
      game.scene.onAfterStepObservable.add(() => game.afterPhysics(simulationStep))
      for (let frame = 0; frame < fps * 4; frame++) game.scene.render()
      expect(game.chain.log.map(e => `${e.cause}:${e.targetId}:${e.hpAfter}`)).toContain('kick:wave1-0-bike:0')
      expect(game.chain.chainKills.get('chain-1'), JSON.stringify(game.chain.log)).toBeGreaterThanOrEqual(4)
      expect(game.chain.log.find(e => e.targetId === 'wave1-3-truck' && e.destroyed)?.chainId).toBe('chain-1')
      expect(new Set(game.chain.log.filter(e => e.destroyed).map(e => e.targetId)).size).toBe(game.chain.defeated)
      for (let frame = 0; frame < fps * 10; frame++) game.scene.render()
      expect(game.scene.meshes.length).toBeLessThanOrEqual(meshCount)
      expect(game.scene.materials.length).toBeLessThanOrEqual(materialCount)
      for (let restart = 0; restart < 3; restart++) {
        game.resetEncounter()
        expect(physics.bodyCount).toBe(8)
        expect(physics.dynamicBodyCount).toBe(0)
        expect(game.chain.log).toEqual([])
        expect(game.scene.meshes).toHaveLength(meshCount)
        expect(game.scene.materials).toHaveLength(materialCount)
      }
    } finally { physics.dispose(); game.dispose(); engine.dispose() }
  })
})


it('freezes a live chain across overlapping pauses, and supports failure/retry plus 20 fresh attempts', async () => {
  const engine = new NullEngine({ renderWidth: 640, renderHeight: 360, textureSize: 256,
    deterministicLockstep: true, lockstepMaxSteps: 6 })
  const delta = vi.spyOn(engine, 'getDeltaTime')
  const game = new GameplayScene(engine)
  const physics = new PhysicsWorld(game.scene)
  const flow = new GameFlow(); const clock = new GameClock()
  let tick = 0, attack = true
  const sync = () => { clock.setRunning(flow.state === 'playing'); game.scene.physicsEnabled = flow.state === 'playing' }
  const frame = (ms = 1000 / 60) => {
    delta.mockReturnValue(Math.min(ms, maxFrameDeltaMs))
    game.scene.render(true, clock.frame(ms).skipSimulation)
  }
  const pause = (reason: 'manual' | 'ad' | 'hidden', active: boolean) => { flow.setPaused(reason, active); sync() }
  try {
    await physics.initialize(game.road, new AbortController().signal); game.connectPhysics(physics)
    flow.ready(); sync()
    game.scene.onBeforeStepObservable.add(() => {
      if (flow.state !== 'playing') return
      game.update(simulationStep, { moveX: 0, kickLeftPressed: attack && ++tick === 60, kickRightPressed: false })
      if (game.failed) { flow.fail(); sync() }
    })
    game.scene.onAfterStepObservable.add(() => { if (flow.state === 'playing') game.afterPhysics(simulationStep) })
    for (let i = 0; i < 90; i++) frame()
    expect(game.chain.defeated).toBe(4)
    const before = { distance: game.driving.travelDistance, log: JSON.stringify(game.chain.log), pose: physics.sample('wave1-0-bike') }
    pause('manual', true); pause('hidden', true); pause('ad', true)
    frame(60_000); frame(60_000)
    pause('hidden', false); pause('ad', false); pause('ad', false); frame(60_000)
    expect({ distance: game.driving.travelDistance, log: JSON.stringify(game.chain.log), pose: physics.sample('wave1-0-bike') }).toEqual(before)
    pause('manual', false); frame(60_000)
    expect(game.driving.travelDistance).toBe(before.distance)
    frame(); expect(game.driving.travelDistance - before.distance).toBeCloseTo(22 / 60)
    // 运行中长帧也最多推进六步；下一帧没有大块历史欠账。
    const distance = game.driving.travelDistance
    frame(60_000); frame()
    expect(game.driving.travelDistance - distance).toBeCloseTo(22 * 7 / 60)

    game.resetEncounter(); attack = false; tick = 0
    for (let i = 0; i < 480; i++) frame()
    expect(flow.state).toBe('failed')
    const failureDistance = game.driving.travelDistance
    frame(60_000); expect(game.driving.travelDistance).toBe(failureDistance)

    game.resetEncounter()
    const meshes = game.scene.meshes.length, materials = game.scene.materials.length
    const observers = game.scene.onBeforeStepObservable.observers.length
    for (let attempt = 0; attempt < 20; attempt++) {
      physics.dropProbe()
      game.resetEncounter(); flow.retry(); clock.reset(); sync(); tick = 0; attack = true
      expect(game.driving.travelDistance).toBe(0)
      expect(physics.bodyCount).toBe(8); expect(physics.dynamicBodyCount).toBe(0)
      expect(game.chain.log).toHaveLength(0)
      expect(game.scene.meshes).toHaveLength(meshes); expect(game.scene.materials).toHaveLength(materials)
      expect(game.scene.onBeforeStepObservable.observers).toHaveLength(observers)
      for (let i = 0; i < 180; i++) frame()
      expect(game.chain.defeated).toBe(4)
    }
  } finally { physics.dispose(); game.dispose(); engine.dispose() }
})
