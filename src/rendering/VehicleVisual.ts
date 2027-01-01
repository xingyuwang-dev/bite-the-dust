import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { Scene } from '@babylonjs/core/scene'
import { createGreyboxBike } from './BikeVisual'
import type { BikeVisual } from './BikeVisual'
import type { Vehicle } from '../entities/Vehicle'
import { vehicleSpecs } from '../entities/Vehicle'

export interface VehicleVisual extends BikeVisual { health(hp: number, max: number): void }

export function createVehicleVisual(scene: Scene, entity: Vehicle): VehicleVisual {
  const spec = vehicleSpecs[entity.kind]
  const material = (name: string, hex: string): StandardMaterial => {
    const mat = new StandardMaterial(`${entity.id}-${name}`, scene)
    mat.diffuseColor = Color3.FromHexString(hex)
    mat.specularColor = Color3.Black()
    return mat
  }
  let visual: BikeVisual
  let updateDamageStage: ((hp: number, max: number) => void) | undefined
  if (entity.kind === 'fragment') {
    const root = new TransformNode(`visual-${entity.id}`, scene)
    const rubble = MeshBuilder.CreateBox(`${entity.id}-rubble`, { width: spec.width, height: spec.height, depth: spec.length }, scene)
    rubble.parent = root; rubble.position.y = spec.height / 2
    rubble.material = material('wood', '#80604a')
    return { root, animate() {}, health() {} }
  }
  if (entity.kind === 'bike') visual = createGreyboxBike(scene, entity.id, '#6ab7a9')
  else if (entity.environment) {
    const root = new TransformNode(`visual-${entity.id}`, scene)
    const wood = material('wood', entity.kind === 'tree' ? '#627953' : '#9d7055')
    const accent = material('accent', entity.kind === 'sign' ? '#e6c37a' : '#694e45')
    const intact: Mesh[] = []
    const add = (name: string, width: number, height: number, depth: number, x: number, y: number, z: number, paint: StandardMaterial) => {
      const mesh = MeshBuilder.CreateBox(`${entity.id}-${name}`, { width, height, depth }, scene)
      mesh.parent = root; mesh.position.set(x, y, z); mesh.material = paint; intact.push(mesh)
      return mesh
    }
    if (entity.kind === 'sign') {
      add('post', 0.18, 2.1, 0.18, 0, 1.05, 0, wood)
      add('board', 1.6, 0.75, 0.12, 0, 2.1, 0, accent)
    } else if (entity.kind === 'tree') {
      add('trunk', 0.48, 2.7, 0.48, 0, 1.35, 0, wood)
      add('crown', 2.2, 1.75, 2.2, 0, 3.05, 0, accent)
    } else {
      add('wall', 3, 2.2, 3.2, 0, 1.1, 0, wood)
      add('roof', 3.6, 0.35, 3.6, 0, 2.38, 0, accent)
      for (const x of [-0.9, 0.9]) add('brace', 0.2, 2.2, 0.2, x, 1.1, -1.7, accent)
    }
    let lastDamageStage = -1
    updateDamageStage = (hp, max) => {
      const stage = hp <= 0 ? 2 : hp <= max / 2 ? 1 : 0
      if (stage === lastDamageStage) return
      lastDamageStage = stage
      const collapsed = hp <= 0
      if (entity.kind === 'shack') for (const mesh of intact) mesh.isVisible = !collapsed
      wood.diffuseColor = Color3.FromHexString(stage === 0 ? entity.kind === 'tree' ? '#627953' : '#9d7055' : '#6b5146')
    }
    visual = { root, animate(_speed, _dt, lean, _side, _extension, flash) {
      root.rotation.z = lean
      wood.emissiveColor.set(flash * 0.7, flash * 0.3, flash * 0.1)
    } }
  }
  else {
    const paint = material('paint', entity.kind === 'truck' ? '#bd9256' : entity.explosive ? '#cf5136' : '#709cab')
    const root = new TransformNode(`visual-${entity.id}`, scene)
    const body = entity.explosive
      ? MeshBuilder.CreateCylinder(`${entity.id}-drum`, { height: spec.height, diameter: spec.width, tessellation: 10 }, scene)
      : MeshBuilder.CreateBox(`${entity.id}-chassis`, { width: spec.width, height: spec.height * 0.6, depth: spec.length }, scene)
    body.parent = root
    body.position.y = entity.explosive ? spec.height / 2 : spec.height * 0.4
    body.material = paint
    if (!entity.explosive) {
      const cabin = MeshBuilder.CreateBox(`${entity.id}-cabin`, { width: spec.width * 0.85, height: spec.height * 0.45, depth: spec.length * 0.45 }, scene)
      cabin.parent = root; cabin.position.set(0, spec.height * 0.8, entity.kind === 'truck' ? 1.1 : 0)
      cabin.material = material('cabin', '#384256')
      for (const x of [-spec.width / 2, spec.width / 2]) for (const z of [-spec.length * 0.32, spec.length * 0.32]) {
        const wheel = MeshBuilder.CreateCylinder(`${entity.id}-wheel`, { diameter: 0.65, height: 0.22, tessellation: 8 }, scene)
        wheel.parent = root; wheel.rotation.z = Math.PI / 2; wheel.position.set(x, 0.35, z); wheel.material = cabin.material
      }
    }
    visual = { root, animate(_speed, _dt, lean, _side, _extension, flash) {
      root.rotation.z = lean
      paint.emissiveColor.set(flash, flash * 0.55, flash * 0.2)
    } }
  }
  const bar = MeshBuilder.CreateBox(`${entity.id}-hp`, { width: 1.3, height: 0.09, depth: 0.12 }, scene)
  bar.parent = visual.root; bar.position.y = Math.max(spec.height, 2.3) + 0.3
  bar.material = material('health', '#b4db77')
  return { ...visual, health(hp, max) {
    bar.isVisible = hp > 0; bar.scaling.x = Math.max(0.01, hp / max)
    updateDamageStage?.(hp, max)
  } }
}
