import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { GameplayScene } from '../src/scenes/GameplayScene'
import { PhysicsWorld } from '../src/physics/PhysicsWorld'
import { simulationStep } from '../src/data/balance'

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
