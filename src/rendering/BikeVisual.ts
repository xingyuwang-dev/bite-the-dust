import { Color3 } from '@babylonjs/core/Maths/math.color'
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import type { Scene } from '@babylonjs/core/scene'
import type { KickSide } from '../systems/CombatSystem'

export interface BikeVisual {
  root: TransformNode
  animate(speed: number, dt: number, lean: number, kickSide: KickSide, extension: number, hitFlash: number): void
}

// 后续 GLB 只需实现这个视觉接口，实体坐标、命中范围与攻击状态仍由规则层持有。
export function createGreyboxBike(scene: Scene, name: string, color: string): BikeVisual {
  const root = new TransformNode(name, scene)
  const bodyMaterial = new StandardMaterial(`${name}-body`, scene)
  bodyMaterial.diffuseColor = Color3.FromHexString(color)
  bodyMaterial.specularColor = Color3.Black()
  const dark = new StandardMaterial(`${name}-dark`, scene)
  dark.diffuseColor = Color3.FromHexString('#242635')
  dark.specularColor = Color3.Black()
  const metal = new StandardMaterial(`${name}-metal`, scene)
  metal.diffuseColor = Color3.FromHexString('#b8a89a')
  metal.specularColor = Color3.Black()
  const box = (part: string, size: [number, number, number], position: [number, number, number], material = bodyMaterial): Mesh => {
    const mesh = MeshBuilder.CreateBox(`${name}-${part}`, { width: size[0], height: size[1], depth: size[2] }, scene)
    mesh.parent = root
    mesh.position.set(...position)
    mesh.material = material
    return mesh
  }
  box('chassis', [0.7, 0.36, 2], [0, 0.8, 0])
  box('tank', [0.65, 0.35, 0.7], [0, 1.08, 0.45])
  box('seat', [0.7, 0.16, 0.9], [0, 1, -0.45], dark)
  box('rider', [0.62, 0.85, 0.5], [0, 1.6, -0.2], dark)
  box('handlebar', [1.2, 0.1, 0.12], [0, 1.35, 0.65], metal)
  const head = MeshBuilder.CreateSphere(`${name}-head`, { diameter: 0.48, segments: 6 }, scene)
  head.parent = root
  head.position.set(0, 2.22, -0.15)
  head.material = metal
  const legs = [-1, 1].map(side => box(`leg-${side}`, [0.24, 0.65, 0.3], [side * 0.48, 0.91, -0.25], dark))
  const wheels = [-0.85, 0.85].map(z => {
    const wheel = MeshBuilder.CreateCylinder(`${name}-wheel-${z}`, { diameter: 0.86, height: 0.26, tessellation: 10 }, scene)
    wheel.parent = root
    wheel.rotation.z = Math.PI / 2
    wheel.position.set(0, 0.45, z)
    wheel.material = dark
    return wheel
  })
  return {
    root,
    animate(speed, dt, lean, kickSide, extension, hitFlash) {
      root.rotation.z = lean
      wheels.forEach(wheel => { wheel.rotation.x += speed * dt / 0.43 })
      legs.forEach((leg, index) => {
        const side = index === 0 ? -1 : 1
        const reach = side === kickSide ? extension : 0
        leg.position.x = side * (0.48 + reach * 0.85)
        leg.position.y = 0.91 + reach * 0.25
        leg.rotation.z = -side * reach * Math.PI / 2
        leg.scaling.y = 1 + reach * 0.8
      })
      bodyMaterial.emissiveColor.set(hitFlash, hitFlash * 0.7, hitFlash * 0.2)
    },
  }
}
