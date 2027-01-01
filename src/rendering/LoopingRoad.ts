import { Color3 } from '@babylonjs/core/Maths/math.color'
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import type { Scene } from '@babylonjs/core/scene'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'

export class LoopingRoad {
  private readonly chunks: TransformNode[] = []
  private readonly decoration: Mesh[] = []
  lowDetail = false
  private readonly length = 24
  private readonly count = 10

  constructor(scene: Scene) {
    const material = (name: string, hex: string): StandardMaterial => {
      const result = new StandardMaterial(name, scene)
      result.diffuseColor = Color3.FromHexString(hex)
      result.specularColor = Color3.Black()
      return result
    }
    const asphalt = material('asphalt', '#343444')
    const sand = material('sand', '#ae684d')
    const stripe = material('road-lines', '#dfb37b')
    const rock = material('rock', '#71435c')
    for (let i = 0; i < this.count; i++) {
      const root = new TransformNode(`road-chunk-${i}`, scene)
      root.position.z = (i - 1) * this.length
      this.chunks.push(root)
      const box = (name: string, width: number, height: number, depth: number, x: number, y: number, z: number, mat: StandardMaterial): void => {
        const mesh = MeshBuilder.CreateBox(`${name}-${i}`, { width, height, depth }, scene)
        mesh.parent = root
        mesh.position.set(x, y, z)
        mesh.material = mat
      }
      box('sand', 250, 0.1, this.length, 0, -0.25, 0, sand)
      box('asphalt', 11, 0.2, this.length, 0, -0.1, 0, asphalt)
      for (const z of [-6, 6]) box('stripe', 0.16, 0.02, 4, 0, 0.015, z, stripe)
      for (const side of [-1, 1]) {
        box('edge', 0.14, 0.02, this.length, side * 5.2, 0.015, 0, stripe)
        const post = MeshBuilder.CreateBox(`post-${i}-${side}`, { width: 0.18, height: 0.9, depth: 0.18 }, scene)
        post.parent = root; post.position.set(side * 5.9, 0.45, 6); post.material = stripe
        this.decoration.push(post)
        const mesa = MeshBuilder.CreateCylinder(`mesa-${i}-${side}`, { diameterTop: 1.4, diameterBottom: 6, height: 5 + i % 3, tessellation: 5 }, scene)
        mesa.parent = root
        mesa.position.set(side * (13 + i % 4), 2.2, 0)
        mesa.material = rock
        this.decoration.push(mesa)
      }
    }
  }

  setLowDetail(value: boolean): void {
    this.lowDetail = value
    for (const mesh of this.decoration) mesh.setEnabled(!value)
  }

  update(distance: number): void {
    for (const chunk of this.chunks) {
      chunk.position.z -= distance
      while (chunk.position.z < -36) chunk.position.z += this.count * this.length
    }
  }
}
