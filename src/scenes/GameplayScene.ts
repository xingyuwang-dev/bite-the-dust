import { Engine } from '@babylonjs/core/Engines/engine'
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight'
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Scene } from '@babylonjs/core/scene'
import type { PlayerInputFrame } from '../input/InputManager'
import { CameraController } from '../rendering/CameraController'

function material(scene: Scene, name: string, hex: string): StandardMaterial {
  const result = new StandardMaterial(name, scene)
  result.diffuseColor = Color3.FromHexString(hex)
  result.specularColor = Color3.Black()
  return result
}

export class GameplayScene {
  readonly scene: Scene
  readonly road: Mesh
  private readonly bike: Mesh
  private readonly camera: CameraController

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

    const asphalt = material(scene, 'asphalt', '#343444')
    const sand = material(scene, 'sand', '#ae684d')
    const line = material(scene, 'road-line', '#dfb37b')
    const rock = material(scene, 'rock', '#71435c')
    const dark = material(scene, 'bike-dark', '#212634')
    const metal = material(scene, 'bike-metal', '#90929b')
    const rust = material(scene, 'bike-rust', '#b4513d')

    const terrain = MeshBuilder.CreateBox('desert', { width: 250, height: 0.1, depth: 200 }, scene)
    terrain.position.set(0, -0.25, 50)
    terrain.material = sand

    this.road = MeshBuilder.CreateBox('road', { width: 11, height: 0.2, depth: 180 }, scene)
    this.road.position.set(0, -0.1, 52)
    this.road.material = asphalt

    for (let z = -15; z < 140; z += 10) {
      const stripe = MeshBuilder.CreateBox(`center-line-${z}`, { width: 0.16, height: 0.02, depth: 4 }, scene)
      stripe.position.set(0, 0.015, z)
      stripe.material = line
    }
    for (const side of [-1, 1]) {
      const edge = MeshBuilder.CreateBox(`edge-${side}`, { width: 0.14, height: 0.02, depth: 180 }, scene)
      edge.position.set(side * 5.2, 0.015, 52)
      edge.material = line
      for (let z = 15; z <= 130; z += 24) {
        const mesa = MeshBuilder.CreateCylinder(`mesa-${side}-${z}`, {
          diameterTop: 1.4,
          diameterBottom: 6,
          height: 5 + (z % 3),
          tessellation: 5,
        }, scene)
        mesa.position.set(side * (13 + (z % 4)), 2.2, z)
        mesa.rotation.y = z * 0.1
        mesa.material = rock
      }
    }

    this.bike = MeshBuilder.CreateBox('bike-root', { width: 0.1, height: 0.1, depth: 0.1 }, scene)
    this.bike.isVisible = false
    this.bike.position.set(0, 0, 2)
    const chassis = MeshBuilder.CreateBox('chassis', { width: 0.9, height: 0.4, depth: 2.25 }, scene)
    chassis.parent = this.bike
    chassis.position.y = 0.75
    chassis.material = rust
    const rider = MeshBuilder.CreateBox('rider', { width: 0.62, height: 1.08, depth: 0.55 }, scene)
    rider.parent = this.bike
    rider.position.set(0, 1.48, -0.25)
    rider.material = dark
    const head = MeshBuilder.CreateSphere('rider-head', { diameter: 0.48, segments: 7 }, scene)
    head.parent = this.bike
    head.position.set(0, 2.18, -0.25)
    head.material = metal
    for (const z of [-0.83, 0.83]) {
      const wheel = MeshBuilder.CreateCylinder(`wheel-${z}`, { diameter: 0.86, height: 0.24, tessellation: 12 }, scene)
      wheel.parent = this.bike
      wheel.rotation.z = Math.PI / 2
      wheel.position.set(0, 0.45, z)
      wheel.material = dark
    }
    this.camera = new CameraController(scene, this.bike)
  }

  update(deltaSeconds: number, input: PlayerInputFrame): void {
    this.bike.position.x = Math.max(-4.1, Math.min(4.1, this.bike.position.x + input.moveX * 4.5 * deltaSeconds))
    this.camera.update(deltaSeconds)
  }

  get entityCount(): number {
    return 1
  }

  dispose(): void {
    this.scene.dispose()
  }
}
