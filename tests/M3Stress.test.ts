import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { GameplayScene } from '../src/scenes/GameplayScene'
import { PhysicsWorld } from '../src/physics/PhysicsWorld'
import { simulationStep } from '../src/data/balance'
import { FrameSamples } from '../src/core/FrameSamples'

vi.mock('@babylonjs/havok', async importOriginal => {
  const actual = await importOriginal<typeof import('@babylonjs/havok')>()
  return { default: () => actual.default({ wasmBinary: readFileSync(new URL('../node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm', import.meta.url)) }) }
})

it('runs a repeatable environment stress encounter with real Havok and releases bodies on reset', async () => {
  const engine = new NullEngine({ renderWidth: 640, renderHeight: 360, textureSize: 256,
    deterministicLockstep: true, lockstepMaxSteps: 6 })
  vi.spyOn(engine, 'getDeltaTime').mockReturnValue(1000 / 60)
  const game = new GameplayScene(engine)
  const physics = new PhysicsWorld(game.scene)
  let tick = 0
  try {
    await physics.initialize(game.road, new AbortController().signal)
    game.connectPhysics(physics)
    game.resetEncounter('stress')
    expect(physics.bodyCount).toBe(24)
    const meshes = game.scene.meshes.length, materials = game.scene.materials.length
    game.scene.onBeforeStepObservable.add(() => game.update(simulationStep,
      { moveX: 0, kickLeftPressed: ++tick === 60, kickRightPressed: false }))
    game.scene.onAfterStepObservable.add(() => game.afterPhysics(simulationStep))
    const beforeObservers = game.scene.onBeforeStepObservable.observers.length
    const afterObservers = game.scene.onAfterStepObservable.observers.length
    let peakFragments = 0
    let peakDynamic = 0
    for (let frame = 0; frame < 60 * 5; frame++) {
      game.scene.render()
      peakFragments = Math.max(peakFragments, [...game.entities.values()].filter(e => e.kind === 'fragment').length)
      peakDynamic = Math.max(peakDynamic, physics.dynamicBodyCount)
    }
    expect(peakFragments).toBeGreaterThanOrEqual(3)
    expect(peakDynamic).toBeGreaterThanOrEqual(3)
    const destroyed = game.chain.log.filter(e => e.destroyed)
    expect(destroyed.length).toBeGreaterThanOrEqual(9)
    expect(destroyed.map(e => e.targetId)).toContain('wave2-11-shack')
    expect(['sign', 'tree', 'shack'].every(kind => destroyed.some(e => e.targetId.endsWith(kind)))).toBe(true)
    expect(destroyed.every(e => e.chainId === 'chain-1')).toBe(true)
    expect(game.chain.log.some(e => e.cause === 'collision' && e.sourceId.includes('-fragment-'))).toBe(true)
    for (let attempt = 0; attempt < 20; attempt++) {
      game.resetEncounter('stress')
      tick = 0
      expect(physics.bodyCount).toBe(24)
      expect(physics.dynamicBodyCount).toBe(0)
      expect(physics.collisionEventCount).toBe(0)
      expect(game.chain.log).toHaveLength(0)
      expect(game.scene.meshes.length).toBe(meshes)
      expect(game.scene.materials.length).toBe(materials)
      expect(game.scene.onBeforeStepObservable.observers.length).toBe(beforeObservers)
      expect(game.scene.onAfterStepObservable.observers.length).toBe(afterObservers)
      for (let frame = 0; frame < 150; frame++) game.scene.render()
      expect(game.chain.defeated).toBeGreaterThanOrEqual(9)
    }
    game.resetEncounter('stress')
    expect(physics.bodyCount).toBe(24)
    expect(game.scene.meshes.length).toBe(meshes)
    expect(game.scene.materials.length).toBe(materials)
  } finally { physics.dispose(); game.dispose(); engine.dispose() }
})

it('reduces only decoration rendering while keeping the same fresh physics chain', async () => {
  const run = async (lowDetail: boolean) => {
    const engine = new NullEngine({ renderWidth: 640, renderHeight: 360, textureSize: 256,
      deterministicLockstep: true, lockstepMaxSteps: 6 })
    vi.spyOn(engine, 'getDeltaTime').mockReturnValue(1000 / 60)
    const game = new GameplayScene(engine)
    const physics = new PhysicsWorld(game.scene)
    let tick = 0
    try {
      await physics.initialize(game.road, new AbortController().signal)
      game.connectPhysics(physics); game.resetEncounter('stress')
      game.setLowDetail(lowDetail)
      expect(physics.bodyCount).toBe(24)
      game.scene.onBeforeStepObservable.add(() => game.update(simulationStep,
        { moveX: 0, kickLeftPressed: ++tick === 60, kickRightPressed: false }))
      game.scene.onAfterStepObservable.add(() => game.afterPhysics(simulationStep))
      for (let frame = 0; frame < 60 * 5; frame++) game.scene.render()
      return { log: game.chain.log, visible: game.scene.getActiveMeshes().length }
    } finally { physics.dispose(); game.dispose(); engine.dispose() }
  }
  const full = await run(false)
  const reduced = await run(true)
  expect(reduced.visible).toBeLessThan(full.visible)
  expect(reduced.log).toEqual(full.log)
})

it('keeps the stress telemetry window bounded and computes p95', () => {
  const samples = new FrameSamples(4)
  for (const value of [1, 2, 3, 100, 4]) samples.add(value)
  expect(samples.count).toBe(4)
  expect(samples.p95).toBe(100)
  samples.add(Number.NaN)
  expect(samples.count).toBe(4)
  samples.reset()
  expect(samples.p95).toBe(0)
})
