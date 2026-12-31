import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'

export class CameraController {
  readonly camera: FreeCamera
  private readonly target: TransformNode

  constructor(scene: Scene, target: TransformNode) {
    this.target = target
    this.camera = new FreeCamera('follow-camera', new Vector3(0, 4.3, -11), scene)
    this.camera.fov = 0.86
    this.camera.minZ = 0.1
    this.camera.maxZ = 250
    this.camera.setTarget(new Vector3(0, 1.3, 14))
    scene.activeCamera = this.camera
  }

  resize(aspect: number): void {
    // 窄屏保持至少 4:3 的水平玩法视野；直行时只改投影，不改变消失点朝向。
    this.camera.fov = 2 * Math.atan(Math.tan(0.86 / 2) * Math.max(1, (4 / 3) / aspect))
  }

  update(deltaSeconds: number): void {
    const smoothing = 1 - Math.exp(-5 * deltaSeconds)
    this.camera.position.x += (this.target.position.x * 0.6 - this.camera.position.x) * smoothing
    // Keep the view direction parallel to +Z while the camera follows lane changes.
    this.camera.setTarget(new Vector3(this.camera.position.x, 1.3, 14))
  }
}
