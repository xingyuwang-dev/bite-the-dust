import HavokPhysics from '@babylonjs/havok'
import havokWasmUrl from '@babylonjs/havok/lib/esm/HavokPhysics.wasm?url'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate'
import { PhysicsEventType, PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin'
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin'
import type { Scene } from '@babylonjs/core/scene'
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh'
import '@babylonjs/core/Physics/physicsEngineComponent'

export class PhysicsWorld {
  private readonly scene: Scene
  private ground?: PhysicsAggregate
  private probe?: { mesh: Mesh; aggregate: PhysicsAggregate; unsubscribe: () => void; age: number }
  private initialized = false
  private collisionCount = 0

  constructor(scene: Scene) {
    this.scene = scene
  }

  async initialize(road: AbstractMesh, signal: AbortSignal): Promise<void> {
    const havok = await HavokPhysics({ locateFile: () => havokWasmUrl })
    if (signal.aborted) return
    const plugin = new HavokPlugin(true, havok)
    if (!this.scene.enablePhysics(new Vector3(0, -9.81, 0), plugin)) {
      throw new Error('Havok physics could not be enabled')
    }
    this.ground = new PhysicsAggregate(road, PhysicsShapeType.BOX, { mass: 0 }, this.scene)
    this.initialized = true
    this.dropProbe()
  }

  dropProbe(): void {
    if (!this.initialized) return
    this.removeProbe()
    const mesh = MeshBuilder.CreateBox('physics-probe', { size: 0.7 }, this.scene)
    mesh.position.set(-3.4, 4, 10)
    const aggregate = new PhysicsAggregate(mesh, PhysicsShapeType.BOX, { mass: 1, restitution: 0.3 }, this.scene)
    aggregate.body.setCollisionCallbackEnabled(true)
    const collisions = aggregate.body.getCollisionObservable()
    const observer = collisions.add((event) => {
      if (event.type === PhysicsEventType.COLLISION_STARTED) this.collisionCount++
    })
    this.probe = { mesh, aggregate, unsubscribe: () => collisions.remove(observer), age: 0 }
  }

  update(deltaSeconds: number): void {
    if (!this.probe) return
    this.probe.age += deltaSeconds
    if (this.probe.age >= 4) this.removeProbe()
  }

  get dynamicBodyCount(): number {
    return this.probe ? 1 : 0
  }

  get collisionEventCount(): number {
    return this.collisionCount
  }

  private removeProbe(): void {
    this.probe?.unsubscribe()
    this.probe?.aggregate.dispose()
    this.probe?.mesh.dispose()
    this.probe = undefined
  }

  dispose(): void {
    this.removeProbe()
    this.ground?.dispose()
    this.ground = undefined
    if (this.initialized) this.scene.disablePhysicsEngine()
    this.initialized = false
  }
}
