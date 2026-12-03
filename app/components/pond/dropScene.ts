import {
  CanvasTexture, DynamicDrawUsage, Group, InstancedMesh, LinearFilter, Matrix4,
  Mesh, OrthographicCamera, Plane, Scene, SphereGeometry, SRGBColorSpace, Vector3, WebGLRenderer, type Texture,
} from 'three'
import { liquid } from './dropOptics'
import { ImpactSurface, pendant } from './dropSurface'
import { SQUASH } from './waves'
export { loadStudio } from './dropOptics'

export type Bead = { x: number; y: number; z: number; radius: number; stretch: number }
export type DropFrame = {
  x: number; surface: number; lift: number; radius: number; grow: number; neck: number
  remnant: number; feed: number; stretch: number; immersion: number; age: number; mirrorAlpha: number
}
const tilt = Math.asin(SQUASH)
const vertical = Math.cos(tilt)

// The lens occupies a narrow strip of the viewport. Everything outside the glass
// stays transparent, including the untouched water and the emerging typography.
export class DropScene {
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new OrthographicCamera(-1, 1, 1, -1, .1, 20000)
  private group = new Group()
  private plate = document.createElement('canvas')
  private ctx: CanvasRenderingContext2D
  private pondCenter = new Vector3()
  private texture: CanvasTexture
  private waterline = new Plane(new Vector3(0, vertical, SQUASH))
  private drop: Mesh<ReturnType<typeof pendant>, ReturnType<typeof liquid>>
  private mirror: typeof this.drop
  private sheet: Mesh<ImpactSurface, ReturnType<typeof liquid>>
  private spray: InstancedMesh<SphereGeometry, ReturnType<typeof liquid>>
  private matrix = new Matrix4()
  private width = 0
  private height = 0
  private strip = 0
  private shotHeight = 0
  private lastSample = -Infinity

  constructor(private canvas: HTMLCanvasElement, private pond: HTMLCanvasElement, width: number, height: number, private environment: Texture) {
    this.plate.width = this.plate.height = 192
    this.ctx = this.plate.getContext('2d', { alpha: false })!
    this.ctx.fillStyle = '#f8f9fc'
    this.ctx.fillRect(0, 0, 192, 192)
    this.texture = new CanvasTexture(this.plate)
    this.texture.colorSpace = SRGBColorSpace
    this.texture.generateMipmaps = false
    this.texture.minFilter = LinearFilter
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
    this.renderer.setClearColor(0, 0)
    this.renderer.localClippingEnabled = true
    this.scene.environment = environment
    this.scene.environmentRotation.set(-.28, .70, 0, 'YXZ')
    this.camera.position.z = 8000
    this.drop = new Mesh(pendant(), liquid(this.texture, this.pondCenter))
    this.drop.material.clippingPlanes = [this.waterline]
    this.mirror = new Mesh(this.drop.geometry, liquid(this.texture, this.pondCenter, 'reflection'))
    this.sheet = new Mesh(new ImpactSurface(), liquid(this.texture, this.pondCenter, 'sheet'))
    this.sheet.material.vertexColors = true
    this.sheet.frustumCulled = false
    this.spray = new InstancedMesh(new SphereGeometry(1, 24, 16), this.drop.material, 6)
    this.spray.instanceMatrix.setUsage(DynamicDrawUsage)
    this.spray.frustumCulled = false
    this.group.rotation.x = tilt
    this.group.add(this.sheet, this.spray)
    this.scene.add(this.group, this.mirror, this.drop)
    this.resize(width, height)
  }

  resize(width: number, height: number) {
    this.width = width
    this.height = height
    this.strip = Math.min(360, width)
    this.canvas.style.width = this.strip + 'px'
    this.shotHeight = height
    this.canvas.style.height = height + 'px'
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setSize(this.strip, height, false)
    Object.assign(this.camera, { left: -this.strip / 2, right: this.strip / 2, top: height / 2, bottom: -height / 2 })
    this.camera.updateProjectionMatrix()
  }

  render(f: DropFrame, beads: Bead[]) {
    const { radius, age } = f
    const surface = this.height / 2 - f.surface
    // Once everything is at the surface, bound both transmission render targets
    // to the splash. Resize only at the cut, then follow the existing pond camera.
    const shotHeight = age < 0 ? this.height : Math.min(this.height, 224)
    if (shotHeight !== this.shotHeight) {
      this.shotHeight = shotHeight
      this.canvas.style.height = shotHeight + 'px'
      this.renderer.setSize(this.strip, shotHeight, false)
      this.camera.top = shotHeight / 2
      this.camera.bottom = -shotHeight / 2
      this.camera.updateProjectionMatrix()
    }
    const top = age < 0 ? 0 : f.surface - shotHeight / 2
    this.camera.position.y = this.height / 2 - top - shotHeight / 2
    this.canvas.style.transform = `translate(${f.x - this.strip / 2}px, ${top}px)`
    const plateY = age < 0 ? f.surface - f.lift : f.surface
    this.pondCenter.set(0, this.height / 2 - plateY, surface)
    this.waterline.constant = -surface * vertical
    // Sample a small patch immediately after the pond's draw, while its WebGL
    // back buffer is valid. The still surface needs fewer updates than the contact rings.
    if (f.grow > 0 && age - this.lastSample >= (age < 0 ? .12 : 1 / 30)) {
      const dpr = this.pond.width / this.width
      this.ctx.drawImage(this.pond, (f.x - 128) * dpr, (plateY - 128) * dpr, 256 * dpr, 256 * dpr, 0, 0, 192, 192)
      this.texture.needsUpdate = true
      this.lastSample = age
    }
    this.drop.visible = f.grow > .002 && f.immersion < 1
    this.mirror.visible = this.drop.visible && f.mirrorAlpha > .002
    if (this.drop.visible) {
      const r = radius * f.grow
      const rx = r / Math.sqrt(f.stretch) * (1 + .12 * f.immersion)
      const ry = r * f.stretch * (1 - .22 * f.immersion)
      const center = ry * (1 - 2.35 * f.immersion)
      this.drop.scale.set(rx, ry, rx)
      this.drop.position.set(0, surface + f.lift + center * vertical, center * SQUASH)
      this.drop.morphTargetInfluences![0] = f.neck
      this.mirror.scale.set(rx, -.77 * ry, rx)
      this.mirror.position.set(0, surface - (f.lift + ry * vertical) * .77, -2)
      this.mirror.morphTargetInfluences![0] = f.neck
      this.mirror.material.opacity = f.mirrorAlpha
    }
    this.group.position.y = surface
    this.group.scale.setScalar(radius)
    this.sheet.visible = age > 0 && age < .73
    if (this.sheet.visible) {
      this.sheet.geometry.update(age)
      this.sheet.material.opacity = Math.min(1, age / .032, (.73 - age) / .16) * (1 - .18 * Math.min(1, age / .36))
    }
    this.spray.count = beads.length
    for (let i = 0; i < beads.length; i++) {
      const b = beads[i], r = b.radius
      this.matrix.makeScale(r / Math.sqrt(b.stretch), r * b.stretch, r / Math.sqrt(b.stretch))
      this.matrix.setPosition(b.x, b.y, b.z)
      this.spray.setMatrixAt(i, this.matrix)
    }
    if (f.remnant > 0) {
      // The upper end of the liquid bridge retracts at the stationary feeding point.
      const r = .102 * f.remnant
      this.matrix.makeScale(r, r * .85, r)
      this.matrix.setPosition(0, f.feed / (radius * vertical), 0)
      this.spray.setMatrixAt(this.spray.count++, this.matrix)
    }
    this.spray.instanceMatrix.needsUpdate = this.spray.count > 0
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.drop.geometry.dispose()
    this.drop.material.dispose()
    this.mirror.material.dispose()
    this.sheet.geometry.dispose()
    this.sheet.material.dispose()
    this.spray.geometry.dispose()
    this.spray.dispose()
    this.environment.dispose()
    this.texture.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.canvas.remove()
  }
}
