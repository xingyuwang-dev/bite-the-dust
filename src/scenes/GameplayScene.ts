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
import { LoopingRoad } from '../rendering/LoopingRoad'
import { DrivingSystem } from '../systems/DrivingSystem'
import { CombatSystem } from '../systems/CombatSystem'
import type { CombatTarget, KickSide } from '../systems/CombatSystem'
import { drivingConfig } from '../data/balance'

interface PracticeTarget extends CombatTarget {
  visual: BikeVisual
  previousZ: number
  flash: number
  hitSide: KickSide
  generation: number
  slot: number
}

export class GameplayScene {
  readonly scene: Scene
  readonly road: Mesh
  readonly driving = new DrivingSystem()
  readonly combat = new CombatSystem()
  hitCount = 0
  feedback = 'GET ALONGSIDE · KICK LEFT OR RIGHT'
  private feedbackTime = 0
  private attackHits = 0
  private previousX = 0
  private previousDistance = 0
  private displayedDistance = 0
  private readonly bike: BikeVisual
  private readonly camera: CameraController
  private readonly roadVisual: LoopingRoad
  private readonly targets: PracticeTarget[]

  constructor(engine: Engine) {
    const scene = new Scene(engine)
    this.scene = scene
    scene.clearColor = Color4.FromHexString('#e69b63ff')
    scene.fogMode = Scene.FOGMODE_LINEAR
    scene.fogStart = 55
    scene.fogEnd = 160
    scene.fogColor = Color3.FromHexString('#b97870')
    const skyLight = new HemisphericLight('sky-light', new Vector3(0, 1, 0), scene)
    skyLight.intensity = 0.85
    const sun = new DirectionalLight('sun', new Vector3(-0.5, -0.8, 0.4), scene)
    sun.intensity = 0.85
    this.roadVisual = new LoopingRoad(scene)
    // 平整路面的碰撞平面保持静止，视觉路段循环移动，避免静态刚体被反复重建。
    this.road = MeshBuilder.CreateBox('road-collider', { width: 11, height: 0.2, depth: 260 }, scene)
    this.road.position.set(0, -0.1, 90)
    this.road.isVisible = false
    this.bike = createGreyboxBike(scene, 'player', '#b4513d')
    this.bike.root.position.z = drivingConfig.playerZ
    this.camera = new CameraController(scene, this.bike.root)
    this.targets = [-1.8, 1.8, -3.2, 3.2].map((x, slot) => {
      const z = slot < 2 ? 7 : 33
      const visual = createGreyboxBike(scene, `practice-${slot}`, x < 0 ? '#63b4ba' : '#c9b54b')
      visual.root.position.set(x, 0, z)
      return { id: `practice-${slot}:0`, slot, generation: 0, x, z, previousZ: z,
        halfWidth: 0.45, halfLength: 1, visual, flash: 0, hitSide: 1 as KickSide }
    })
  }

  update(dt: number, input: PlayerInputFrame): void {
    this.previousX = this.driving.x
    this.previousDistance = this.driving.travelDistance
    this.driving.update(dt, input.moveX)
    for (const target of this.targets) {
      target.previousZ = target.z
      target.z -= (drivingConfig.cruiseSpeed - drivingConfig.trafficSpeed) * dt
      target.flash = Math.max(0, target.flash - dt)
      if (target.z < -14) {
        target.z += 52
        target.previousZ = target.z
        target.generation++
        target.id = `practice-${target.slot}:${target.generation}`
        target.flash = 0
      }
    }
    const oldAttack = this.combat.attackId
    const wasAttacking = this.combat.cooldownRemaining > 0
    const hits = this.combat.update(dt, input, { x: this.driving.x, z: drivingConfig.playerZ }, this.targets)
    if (this.combat.attackId !== oldAttack) this.attackHits = 0
    for (const hit of hits) {
      const target = this.targets.find(target => target.id === hit.targetId)!
      target.flash = 0.35
      target.hitSide = hit.side
      this.hitCount++
      this.attackHits++
      this.feedback = `${hit.side === -1 ? 'LEFT' : 'RIGHT'} HIT · ${this.hitCount}`
      this.feedbackTime = 0.8
    }
    if (wasAttacking && this.combat.phase === 'idle' && this.attackHits === 0) {
      this.feedback = `${this.combat.side === -1 ? 'LEFT' : 'RIGHT'} MISS`
      this.feedbackTime = 0.7
    }
    this.feedbackTime = Math.max(0, this.feedbackTime - dt)
    if (this.feedbackTime === 0) this.feedback = 'GET ALONGSIDE · KICK LEFT OR RIGHT'
  }

  render(alpha: number, dt: number): void {
    const distance = this.previousDistance + (this.driving.travelDistance - this.previousDistance) * alpha
    this.roadVisual.update(distance - this.displayedDistance)
    this.displayedDistance = distance
    this.bike.root.position.x = this.previousX + (this.driving.x - this.previousX) * alpha
    this.bike.animate(drivingConfig.cruiseSpeed, dt, -this.driving.velocityX * 0.025,
      this.combat.side, this.combat.extension, 0)
    for (const target of this.targets) {
      const reaction = target.flash / 0.35
      target.visual.root.position.set(target.x + target.hitSide * reaction * 0.25, 0,
        target.previousZ + (target.z - target.previousZ) * alpha)
      target.visual.animate(drivingConfig.trafficSpeed, dt, -target.hitSide * reaction * 0.22, 1, 0, reaction)
    }
    this.camera.update(dt)
  }

  get entityCount(): number {
    return 1 + this.targets.length
  }

  snapInterpolation(): void {
    this.previousX = this.driving.x
    this.previousDistance = this.driving.travelDistance
    this.targets.forEach(target => { target.previousZ = target.z })
  }

  dispose(): void {
    this.scene.dispose()
  }
}
