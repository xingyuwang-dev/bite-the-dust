import HavokPhysics from '@babylonjs/havok'
import { physicsWasmUrl } from '../assets/AssetManifest'
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate'
import { PhysicsEventType, PhysicsMotionType, PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin'
import type { IBasePhysicsCollisionEvent } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin'
import type { PhysicsBody } from '@babylonjs/core/Physics/v2/physicsBody'
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin'
import type { Scene } from '@babylonjs/core/scene'
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh'
import { vehicleSpecs } from '../entities/Vehicle'
import type { Vehicle, Velocity } from '../entities/Vehicle'
import type { ContactEvent } from './CollisionRouter'
import '@babylonjs/core/Physics/physicsEngineComponent'

interface Handle { mesh: Mesh; aggregate: PhysicsAggregate; mass: number; dynamic: boolean }

export class PhysicsWorld {
  private readonly scene: Scene
  private ground?: PhysicsAggregate
  private probe?: { mesh: Mesh; aggregate: PhysicsAggregate; age: number }
  private initialized = false
  private tick = 0
  private collisionCount = 0
  private readonly handles = new Map<string, Handle>()
  private readonly ids = new Map<PhysicsBody, string>()
  private readonly velocities = new Map<string, Velocity>()
  private readonly contacts: ContactEvent[] = []

  constructor(scene: Scene) { this.scene = scene }

  async initialize(road: AbstractMesh, signal: AbortSignal, wasmBinary?: ArrayBuffer): Promise<void> {
    const havok = await HavokPhysics({ locateFile: () => physicsWasmUrl, ...(wasmBinary ? { wasmBinary } : {}) })
    if (signal.aborted) return
    const plugin = new HavokPlugin(true, havok)
    if (!this.scene.enablePhysics(new Vector3(0, -9.81, 0), plugin)) throw new Error('Havok physics could not be enabled')
    this.ground = new PhysicsAggregate(road, PhysicsShapeType.BOX, { mass: 0, friction: 0.45 }, this.scene)
    plugin.onCollisionObservable.add(event => this.recordContact(event))
    plugin.onCollisionEndedObservable.add(event => this.recordContact(event))
    this.initialized = true
  }

  addVehicle(vehicle: Vehicle): Mesh {
    const spec = vehicleSpecs[vehicle.kind]
    const mesh = MeshBuilder.CreateBox(`body-${vehicle.id}`, { width: spec.width, height: spec.height, depth: spec.length }, this.scene)
    mesh.position.set(vehicle.x, vehicle.y, vehicle.z)
    mesh.isVisible = false
    const aggregate = new PhysicsAggregate(mesh, PhysicsShapeType.BOX, { mass: spec.mass, friction: 0.4, restitution: 0.05 }, this.scene)
    aggregate.body.setMotionType(PhysicsMotionType.ANIMATED)
    aggregate.body.setCollisionCallbackEnabled(true)
    aggregate.body.setCollisionEndedCallbackEnabled(true)
    aggregate.body.setLinearDamping(0.12)
    aggregate.body.setAngularDamping(0.4)
    this.handles.set(vehicle.id, { mesh, aggregate, mass: spec.mass, dynamic: false })
    this.ids.set(aggregate.body, vehicle.id)
    return mesh
  }

  moveControlled(vehicle: Vehicle): void {
    this.handles.get(vehicle.id)?.aggregate.body.setTargetTransform(new Vector3(vehicle.x, vehicle.y, vehicle.z), Quaternion.Identity())
  }

  beforeStep(tick: number): void {
    this.tick = tick
    for (const [id, handle] of this.handles) {
      const v = handle.aggregate.body.getLinearVelocity()
      this.velocities.set(id, { x: v.x, y: v.y, z: v.z })
    }
  }

  private recordContact(event: IBasePhysicsCollisionEvent): void {
    const a = this.ids.get(event.collider)
    const b = this.ids.get(event.collidedAgainst)
    if (!a || !b) return
    const velocityA = this.velocities.get(a) ?? { x: 0, y: 0, z: 0 }
    const velocityB = this.velocities.get(b) ?? { x: 0, y: 0, z: 0 }
    const kind = event.type === PhysicsEventType.COLLISION_FINISHED ? 'end' : event.type === PhysicsEventType.COLLISION_STARTED ? 'start' : 'continue'
    if (kind === 'start') this.collisionCount++
    this.contacts.push({ a, b, kind, tick: this.tick, velocityA, velocityB,
      relativeSpeed: Math.hypot(velocityA.x - velocityB.x, velocityA.y - velocityB.y, velocityA.z - velocityB.z) })
  }

  takeContacts(): ContactEvent[] { return this.contacts.splice(0) }

  launch(id: string, velocity: Velocity): void {
    const handle = this.handles.get(id)
    if (!handle || handle.dynamic) return
    handle.dynamic = true
    const body = handle.aggregate.body
    body.setMotionType(PhysicsMotionType.DYNAMIC)
    body.setMassProperties({ mass: handle.mass })
    body.setLinearVelocity(Vector3.Zero())
    body.applyImpulse(new Vector3(velocity.x, velocity.y, velocity.z).scale(handle.mass), handle.mesh.position)
    body.setAngularVelocity(new Vector3(0.8, 0.6, -Math.sign(velocity.x) * 2.2))
  }

  sample(id: string): { x: number; y: number; z: number; speed: number } | undefined {
    const handle = this.handles.get(id)
    if (!handle) return
    const p = handle.mesh.position
    return { x: p.x, y: p.y, z: p.z, speed: handle.aggregate.body.getLinearVelocity().length() }
  }

  settle(id: string): void {
    const handle = this.handles.get(id)
    if (!handle) return
    handle.aggregate.body.setLinearVelocity(Vector3.Zero())
    handle.aggregate.body.setAngularVelocity(Vector3.Zero())
    handle.aggregate.body.setMotionType(PhysicsMotionType.STATIC)
    handle.dynamic = false
  }

  remove(id: string): void {
    const handle = this.handles.get(id)
    if (!handle) return
    this.ids.delete(handle.aggregate.body)
    this.velocities.delete(id)
    handle.aggregate.dispose()
    handle.mesh.dispose(false, true)
    this.handles.delete(id)
  }

  clearVehicles(): void {
    this.removeProbe()
    for (const id of this.handles.keys()) this.remove(id)
    this.contacts.length = 0
    this.collisionCount = 0
  }

  dropProbe(): void {
    if (!this.initialized) return
    this.removeProbe()
    const mesh = MeshBuilder.CreateBox('physics-probe', { size: 0.7 }, this.scene)
    mesh.position.set(-3.4, 4, 10)
    const aggregate = new PhysicsAggregate(mesh, PhysicsShapeType.BOX, { mass: 1, restitution: 0.3 }, this.scene)
    this.probe = { mesh, aggregate, age: 0 }
  }

  update(dt: number): void {
    if (!this.probe) return
    this.probe.age += dt
    if (this.probe.age >= 4) this.removeProbe()
  }
  get dynamicBodyCount(): number { return [...this.handles.values()].filter(h => h.dynamic).length + (this.probe ? 1 : 0) }
  get bodyCount(): number { return this.handles.size }
  get collisionEventCount(): number { return this.collisionCount }
  private removeProbe(): void { this.probe?.aggregate.dispose(); this.probe?.mesh.dispose(); this.probe = undefined }
  dispose(): void {
    this.clearVehicles(); this.removeProbe(); this.ground?.dispose(); this.ground = undefined
    if (this.initialized) this.scene.disablePhysicsEngine()
    this.initialized = false
  }
}
