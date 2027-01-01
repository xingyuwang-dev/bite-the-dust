import type { Engine } from '@babylonjs/core/Engines/engine'
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight'
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { Scene } from '@babylonjs/core/scene'
import type { PlayerInputFrame } from '../input/InputManager'
import { CameraController } from '../rendering/CameraController'
import { createGreyboxBike } from '../rendering/BikeVisual'
import type { BikeVisual } from '../rendering/BikeVisual'
import { createVehicleVisual } from '../rendering/VehicleVisual'
import type { VehicleVisual } from '../rendering/VehicleVisual'
import { LoopingRoad } from '../rendering/LoopingRoad'
import { DrivingSystem } from '../systems/DrivingSystem'
import { CombatSystem } from '../systems/CombatSystem'
import { ChainSystem } from '../systems/ChainSystem'
import type { Knockout } from '../systems/ChainSystem'
import { CollisionRouter } from '../physics/CollisionRouter'
import { ImpulseController } from '../physics/ImpulseController'
import type { PhysicsWorld } from '../physics/PhysicsWorld'
import { createVehicle, isAlive } from '../entities/Vehicle'
import type { Vehicle, VehicleKind } from '../entities/Vehicle'
import { drivingConfig } from '../data/balance'

export class GameplayScene {
  readonly scene: Scene
  readonly road: Mesh
  readonly driving = new DrivingSystem()
  combat = new CombatSystem()
  readonly chain = new ChainSystem()
  readonly entities = new Map<string, Vehicle>()
  hitCount = 0
  failed = false
  feedback = 'KICK A BIKE INTO THE CONVOY'
  private feedbackTime = 0
  private attackHits = 0
  private displayedDistance = 0
  private tick = 0
  private wave = 0
  private waveKills = 0
  private encounterMode: 'convoy' | 'stress' = 'convoy'
  private physics?: PhysicsWorld
  private readonly visuals = new Map<string, VehicleVisual>()
  private readonly router = new CollisionRouter()
  private readonly impulses = new ImpulseController()
  private readonly bike: BikeVisual
  private readonly camera: CameraController
  private readonly roadVisual: LoopingRoad

  constructor(engine: Engine) {
    const scene = new Scene(engine)
    this.scene = scene
    scene.clearColor = Color4.FromHexString('#e69b63ff')
    scene.fogMode = Scene.FOGMODE_LINEAR; scene.fogStart = 55; scene.fogEnd = 160
    scene.fogColor = Color3.FromHexString('#b97870')
    const skyLight = new HemisphericLight('sky-light', new Vector3(0, 1, 0), scene)
    skyLight.intensity = 0.85
    const sun = new DirectionalLight('sun', new Vector3(-0.5, -0.8, 0.4), scene)
    sun.intensity = 0.85
    this.roadVisual = new LoopingRoad(scene)
    this.road = MeshBuilder.CreateBox('road-collider', { width: 250, height: 0.2, depth: 260 }, scene)
    this.road.position.set(0, -0.1, 90); this.road.isVisible = false
    this.bike = createGreyboxBike(scene, 'player', '#b4513d')
    this.bike.root.position.z = drivingConfig.playerZ
    this.camera = new CameraController(scene, this.bike.root)
  }

  connectPhysics(physics: PhysicsWorld): void { this.physics = physics; this.spawnEncounter() }

  private spawnEncounter(): void {
    if (!this.physics) return
    this.wave++
    this.waveKills = this.chain.defeated
    const layout: [VehicleKind, number, number][] = [
      ['bike', -1.6, 7], ['car', -3.8, 9], ['car', -6.5, 11.6], ['truck', -9.8, 14.9],
      ['car', 1.8, 7], ['bike', 4.4, 9.2], ['barrel', 6.8, 11.4], ['truck', 9.6, 14.2],
    ]
    if (this.encounterMode === 'stress') layout.push(
      ['tank', -12.8, 16.2], ['sign', -14.6, 16.5], ['tree', -15.9, 18], ['shack', -17.1, 17.6],
      ['barrel', -13.8, 19], ['sign', -19.2, 20], ['tree', -20.3, 21], ['shack', -22.6, 21],
      ['tank', 12.6, 16.1], ['sign', 14.5, 16.5], ['tree', 15.8, 18], ['shack', 17.2, 17.5],
      ['barrel', 13.6, 19], ['sign', 19.2, 20], ['tree', 20.3, 21], ['shack', 22.6, 21],
    )
    layout.forEach(([kind, x, z], slot) => {
      const entity = createVehicle(`wave${this.wave}-${slot}-${kind}`, kind, x, z)
      const body = this.physics!.addVehicle(entity)
      const visual = createVehicleVisual(this.scene, entity)
      visual.root.parent = body; visual.root.position.y = -entity.height / 2
      this.entities.set(entity.id, entity); this.visuals.set(entity.id, visual)
    })
  }

  resetEncounter(mode: 'convoy' | 'stress' = this.encounterMode): void {
    this.encounterMode = mode
    this.physics?.clearVehicles(); this.entities.clear(); this.visuals.clear(); this.router.clear(); this.chain.reset()
    this.combat = new CombatSystem(); this.hitCount = 0; this.tick = 0
    this.failed = false
    this.driving.x = 0; this.driving.velocityX = 0; this.driving.travelDistance = 0
    this.displayedDistance = 0
    this.feedback = 'KICK A BIKE INTO THE CONVOY'; this.feedbackTime = 0; this.attackHits = 0
    this.spawnEncounter()
  }

  update(dt: number, input: PlayerInputFrame): void {
    if (!this.physics || this.failed) return
    this.tick++
    this.driving.update(dt, input.moveX)
    for (const entity of this.entities.values()) {
      if (isAlive(entity)) {
        entity.z -= (drivingConfig.cruiseSpeed - drivingConfig.trafficSpeed) * dt
        entity.reactionTime = Math.max(0, entity.reactionTime - dt)
        if (entity.reactionTime === 0) entity.state = 'normal'
        if (entity.z < -6) this.remove(entity)
      } else if (entity.state === 'settled') {
        entity.settledTime += dt
        if (entity.settledTime > 1) this.remove(entity)
      }
    }
    if (this.entities.size === 0) {
      if (this.chain.defeated === this.waveKills) { this.failed = true; return }
      this.spawnEncounter()
    }
    const oldAttack = this.combat.attackId
    const wasAttacking = this.combat.cooldownRemaining > 0
    const hits = this.combat.update(dt, input, { x: this.driving.x, z: drivingConfig.playerZ }, [...this.entities.values()].filter(isAlive))
    if (oldAttack !== this.combat.attackId) this.attackHits = 0
    for (const hit of hits) {
      this.hitCount++; this.attackHits++
      this.chain.enqueue({ eventId: `kick-${hit.attackId}`, sourceId: 'player', targetId: hit.targetId,
        amount: 35, cause: 'kick', chainId: `chain-${hit.attackId}`, tick: this.tick,
        velocity: { x: hit.side * 14, y: 1.4, z: 9 } })
      this.feedback = `${hit.side === -1 ? 'LEFT' : 'RIGHT'} HIT`; this.feedbackTime = 0.8
    }
    this.applyKnockouts(this.chain.resolve(this.entities))
    // 致命命中先切换动态体，再提交仍存活车辆的目标位置，避免 Havok 的待执行目标覆盖击飞冲量。
    for (const entity of this.entities.values()) if (isAlive(entity)) this.physics.moveControlled(entity)
    if (wasAttacking && this.combat.phase === 'idle' && this.attackHits === 0) {
      this.feedback = 'MISS · GET ALONGSIDE'; this.feedbackTime = 0.7
    }
    this.feedbackTime = Math.max(0, this.feedbackTime - dt)
    if (this.feedbackTime === 0) this.feedback = 'KICK A BIKE INTO THE CONVOY'
    this.physics.update(dt)
    this.physics.beforeStep(this.tick)
  }

  afterPhysics(dt: number): void {
    if (!this.physics) return
    const contacts = this.router.route(this.physics.takeContacts())
    this.chain.contacts(contacts, this.entities)
    const knockouts = this.chain.resolve(this.entities)
    this.applyKnockouts(knockouts)
    if (knockouts.length > 0) {
      this.feedback = `CHAIN ×${this.chain.chainKills.get(this.chain.currentChain) ?? 0} · ${this.chain.currentChain}`
      this.feedbackTime = 1.5
    }
    for (const entity of this.entities.values()) {
      if (entity.state !== 'knockout') continue
      const sample = this.physics.sample(entity.id)
      if (!sample) continue
      entity.x = sample.x; entity.y = sample.y; entity.z = sample.z
      entity.quietTime = sample.speed < 0.8 ? entity.quietTime + dt : 0
      if (entity.quietTime > 0.6 || Math.abs(entity.x) > 30 || entity.z < -24 || entity.z > 110 || entity.y < -8) {
        entity.state = 'settled'; this.physics.settle(entity.id)
      }
    }
  }

  private applyKnockouts(knockouts: readonly Knockout[]): void {
    if (!this.physics) return
    this.impulses.apply(this.physics, knockouts)
    for (const knockout of knockouts) {
      const parent = this.entities.get(knockout.id)
      if (parent?.kind !== 'shack') continue
      for (const [index, offsetX, offsetZ] of [[0, -0.8, -0.7], [1, 0.7, -0.2], [2, 0, 0.8]] as const) {
        const fragment = createVehicle(`${parent.id}-fragment-${index}`, 'fragment', parent.x + offsetX, parent.z + offsetZ)
        fragment.y = parent.y + 0.45
        fragment.hp = 0; fragment.state = 'knockout'; fragment.chainId = knockout.chainId
        const body = this.physics.addVehicle(fragment)
        const visual = createVehicleVisual(this.scene, fragment)
        visual.root.parent = body; visual.root.position.y = -fragment.height / 2
        this.entities.set(fragment.id, fragment); this.visuals.set(fragment.id, visual)
        this.physics.launch(fragment.id, {
          x: knockout.velocity.x * 0.75 + (index - 1) * 2,
          y: 2.8 + index * 0.4,
          z: knockout.velocity.z * 0.75 + (index - 1),
        })
      }
    }
  }

  private remove(entity: Vehicle): void {
    entity.state = 'despawned'
    this.physics?.remove(entity.id); this.entities.delete(entity.id); this.visuals.delete(entity.id)
    this.router.forget(entity.id); this.chain.forget(entity.id, this.entities)
  }

  render(dt: number): void {
    this.roadVisual.update(this.driving.travelDistance - this.displayedDistance)
    this.displayedDistance = this.driving.travelDistance
    this.bike.root.position.x = this.driving.x
    this.bike.animate(drivingConfig.cruiseSpeed, dt, -this.driving.velocityX * 0.025, this.combat.side, this.combat.extension, 0)
    for (const entity of this.entities.values()) {
      const visual = this.visuals.get(entity.id)!
      visual.health(entity.hp, entity.maxHp)
      visual.animate(isAlive(entity) ? drivingConfig.trafficSpeed : 0, dt,
        entity.reactionTime * 0.6, 1, 0, entity.reactionTime / 0.3)
    }
    this.camera.update(dt)
  }

  get entityCount(): number { return 1 + this.entities.size }
  get mode(): 'convoy' | 'stress' { return this.encounterMode }
  get lowDetail(): boolean { return this.roadVisual.lowDetail }
  setLowDetail(value: boolean): void { this.roadVisual.setLowDetail(value) }
  resize(aspect: number): void { this.camera.resize(aspect) }
  get encounterSummary(): string {
    return [...this.entities.values()].map(e => `${e.id} ${e.hp}/${e.maxHp} ${e.state} ${e.chainId ?? ''}`).join('\n')
  }
  dispose(): void { this.scene.dispose() }
}
