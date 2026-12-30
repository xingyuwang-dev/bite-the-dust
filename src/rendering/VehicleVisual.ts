import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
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
  if (entity.kind === 'bike') visual = createGreyboxBike(scene, entity.id, '#6ab7a9')
  else {
    const paint = material('paint', entity.kind === 'truck' ? '#bd9256' : entity.kind === 'barrel' ? '#cf5136' : '#709cab')
    const root = new TransformNode(`visual-${entity.id}`, scene)
    const body = entity.kind === 'barrel'
      ? MeshBuilder.CreateCylinder(`${entity.id}-drum`, { height: spec.height, diameter: spec.width, tessellation: 10 }, scene)
      : MeshBuilder.CreateBox(`${entity.id}-chassis`, { width: spec.width, height: spec.height * 0.6, depth: spec.length }, scene)
    body.parent = root
    body.position.y = entity.kind === 'barrel' ? spec.height / 2 : spec.height * 0.4
    body.material = paint
    if (entity.kind !== 'barrel') {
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
  return { ...visual, health(hp, max) { bar.isVisible = hp > 0; bar.scaling.x = Math.max(0.01, hp / max) } }
}
