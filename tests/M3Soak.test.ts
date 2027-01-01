import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { setFlagsFromString, writeHeapSnapshot } from 'node:v8'
import { it, vi } from 'vitest'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { GameplayScene } from '../src/scenes/GameplayScene'
import { PhysicsWorld } from '../src/physics/PhysicsWorld'
import { simulationStep } from '../src/data/balance'

vi.mock('@babylonjs/havok', async importOriginal => {
  const actual = await importOriginal<typeof import('@babylonjs/havok')>()
  return { default: () => actual.default({ wasmBinary: readFileSync(new URL('../node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm', import.meta.url)) }) }
})

// pnpm profile:m3:soak；单独运行，避免常规单测每次承担 200 轮物理压测。
const soak = process.env.M3_SOAK === '1' ? it : it.skip
soak('real-Havok stress chains return to the same resource baseline', async () => {
  setFlagsFromString('--expose_gc')
  const collectGarbage = runInNewContext('gc') as () => void
  class FixedEngine extends NullEngine { override getDeltaTime(): number { return 1000 / 60 } }
  const engine = new FixedEngine({ renderWidth: 640, renderHeight: 360, textureSize: 256,
    deterministicLockstep: true, lockstepMaxSteps: 6 })
  const game = new GameplayScene(engine)
  const physics = new PhysicsWorld(game.scene)
  let tick = 0
  const memoryMb: { cycle: number; heap: number; external: number; nodes: number; geometries: number; observables: number; imageObservers: number }[] = []
  try {
    await physics.initialize(game.road, new AbortController().signal)
    game.connectPhysics(physics); game.resetEncounter('stress')
    const meshes = game.scene.meshes.length, materials = game.scene.materials.length
    game.scene.onBeforeStepObservable.add(() => game.update(simulationStep,
      { moveX: 0, kickLeftPressed: ++tick === 60 && process.env.M3_SOAK_NO_KICK !== '1', kickRightPressed: false }))
    game.scene.onAfterStepObservable.add(() => game.afterPhysics(simulationStep))
    const cycles = Number(process.env.M3_SOAK_CYCLES ?? 200)
    const noPlay = process.env.M3_SOAK_NO_PLAY === '1'
    for (let cycle = 1; cycle <= cycles; cycle++) {
      tick = 0
      if (!noPlay) {
        for (let frame = 0; frame < 150; frame++) game.scene.render()
        if (process.env.M3_SOAK_NO_KICK !== '1' && game.chain.defeated < 9) throw new Error(`cycle ${cycle}: chain stopped at ${game.chain.defeated} KO`)
      }
      game.resetEncounter('stress')
      if (physics.bodyCount !== 24 || physics.dynamicBodyCount !== 0 ||
        game.scene.meshes.length !== meshes || game.scene.materials.length !== materials) {
        throw new Error(`cycle ${cycle}: resources did not return to baseline`)
      }
      if (cycle % 20 === 0) {
        // NullEngine 可以同步跑完数千帧；让 Babylon 的异步清理任务有机会执行。
        await new Promise(resolve => setTimeout(resolve, Number(process.env.M3_SOAK_SETTLE_MS ?? 250)))
        collectGarbage(); collectGarbage()
        if (process.env.M3_HEAP_SNAPSHOTS === '1' && (cycle === 20 || cycle === 60)) {
          console.info(`M3 heap snapshot cycle ${cycle}:`, writeHeapSnapshot(`/tmp/m3-heap-${cycle}.heapsnapshot`))
        }
        const memory = process.memoryUsage()
        memoryMb.push({ cycle, heap: Number((memory.heapUsed / 1048576).toFixed(1)),
          external: Number((memory.external / 1048576).toFixed(1)),
          nodes: game.scene.transformNodes.length, geometries: game.scene.geometries.length,
          observables: game.scene.onBeforeStepObservable.observers.length + game.scene.onAfterStepObservable.observers.length,
          imageObservers: game.scene.imageProcessingConfiguration.onUpdateParameters.observers.length })
      }
    }
    console.info('M3 soak post-GC memory MB:', JSON.stringify(memoryMb.filter(x => x.cycle === 20 || x.cycle % 100 === 0 || x.cycle === cycles)))
  } finally { physics.dispose(); game.dispose(); engine.dispose() }
}, 120_000)
