// The pond, in three.js: a real surface of water seen from above at an angle, over
// a pale floor that the light dances on, with the work floating in it as slabs of
// glass. The waves are simulated, and the cards stand in the simulation, so a wave
// that reaches one wraps around it, comes back off it, and laps up over its rim.
// The words stay real HTML on top; each card keeps a real link, laid exactly over
// its slab, so clicking, focus and the video all work as before.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DataTexture, DepthTexture, DoubleSide, RGBAFormat, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, NearestFilter, PerspectiveCamera, PlaneGeometry, UnsignedIntType, Scene, ShaderMaterial, Shape, ExtrudeGeometry, SRGBColorSpace, Texture, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three'
import { waterVertex, waterFragment, floorVertex, floorFragment, causticVertex, causticFragment, glassVertex, glassFragment } from './lakeSurface'
import { SurfaceField } from './surfaceField'
import { layoutBox, paintText } from './reflections'
import { koiStrip, VERTICES, type Area, type FishPose } from './swimmer'
import { Blossom } from './blossom'
import { paintKoi } from './koi'

const FLOOR = -43
const KOI_DEPTH = -26
const SLAB = 19
// How far the top of a card stands above still water, in scene units.
const FREEBOARD = 2.15
const STEP = 1 / 60

type Box = { x: number; y: number; width: number; height: number }
export type CardState = { alpha: number; lift: number; held: boolean }
type Card = {
  group: Group; slab: Mesh<ExtrudeGeometry, ShaderMaterial>; faceTexture: CanvasTexture
  width: number; depth: number; yaw: number; pixelLift: number
  y: number; vy: number; pitch: number; vp: number; roll: number; vr: number; press: number
  /** Whether it stands in the water yet: until it has come up, waves pass where it will be. */
  solid: boolean
}

// The shallow-water wave equation with a reflecting boundary inside each slab.
class Ripples {
  h: Float32Array
  prev: Float32Array
  blocked: Uint8Array
  sponge: Float32Array
  remaining = 0
  constructor(readonly nx: number, readonly nz: number) {
    const n = nx * nz
    this.h = new Float32Array(n)
    this.prev = new Float32Array(n)
    this.blocked = new Uint8Array(n)
    this.sponge = new Float32Array(n)
    // The edges of the grid soak waves up, so the pond seems to go on.
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
      const edge = Math.min(x, z, nx - 1 - x, nz - 1 - z)
      this.sponge[z * nx + x] = edge < 14 ? .94 + .055 * edge / 14 : .996
    }
  }
  step() {
    // After the last reflected tail has died out, swell and passing
    // wavefronts run entirely on the GPU until the next impact.
    if (!this.remaining) return
    if (--this.remaining === 0) {
      this.h.fill(0)
      this.prev.fill(0)
      return
    }
    const { nx, nz, h, prev, blocked, sponge } = this
    for (let z = 1; z < nz - 1; z++) {
      let i = z * nx + 1
      for (let x = 1; x < nx - 1; x++, i++) {
        if (blocked[i]) { prev[i] = 0; continue }
        const mid = h[i]
        const lap = (blocked[i - 1] ? mid : h[i - 1]) + (blocked[i + 1] ? mid : h[i + 1])
          + (blocked[i - nx] ? mid : h[i - nx]) + (blocked[i + nx] ? mid : h[i + nx]) - 4 * mid
        prev[i] = mid + (mid - prev[i]) * sponge[i] + .42 * lap
      }
    }
    this.h = prev
    this.prev = h
  }
  disturb(gx: number, gz: number, amount: number, radius: number) {
    this.remaining = 480
    const r = Math.ceil(radius * 2.5)
    for (let z = Math.max(1, Math.floor(gz - r)); z <= Math.min(this.nz - 2, Math.ceil(gz + r)); z++) {
      for (let x = Math.max(1, Math.floor(gx - r)); x <= Math.min(this.nx - 2, Math.ceil(gx + r)); x++) {
        const i = z * this.nx + x
        if (this.blocked[i]) continue
        const d2 = ((x - gx) ** 2 + (z - gz) ** 2) / (radius * radius)
        // The dip displaces a collar of equal volume. Repeated drops should
        // leave the mean water level at the freeboard used for buoyancy.
        const k = amount * (1 - d2) * Math.exp(-d2)
        this.h[i] += k
        this.prev[i] += k
      }
    }
  }
}

// The page coordinates a world point lands on, and the world point under a page pixel.
function ndc(camera: PerspectiveCamera, x: number, y: number, width: number, height: number, level = 0) {
  const dir = new Vector3(x / width * 2 - 1, -(y / height * 2 - 1), .5).unproject(camera).sub(camera.position).normalize()
  const t = (level - camera.position.y) / dir.y
  return camera.position.clone().addScaledVector(dir, t)
}

export class Lake {
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera(30, 1, 10, 20000)
  private target = new WebGLRenderTarget(1, 1)
  private water!: Mesh<PlaneGeometry, ShaderMaterial>
  private floor!: Mesh<PlaneGeometry, ShaderMaterial>
  private lightScene = new Scene()
  private lightField = new WebGLRenderTarget(1,1,{depthBuffer:false})
  private lightMaterial = new ShaderMaterial({
    vertexShader:causticVertex, fragmentShader:causticFragment, depthTest:false, depthWrite:false,
    uniforms:{time:{value:0},lightBounds:{value:[0,0,1,1]}},
  })
  private lightAt = -Infinity
  private heights!: DataTexture
  private field!: SurfaceField
  private fieldDirty = true
  private lastFieldTime = -1
  private ripples!: Ripples
  private domain = [0, 0, 1, 1]
  private cell = 10
  private cards: Card[] = []
  private readonly noseLift = { value: 0 }
  private koi: Mesh
  private koiShadow: Mesh
  private titleTexture: CanvasTexture | null = null
  private selfieTexture: Texture | null = null
  private selfieVideo: HTMLVideoElement | null = null
  private selfieMix = 0
  private selfieTarget = 0
  private width = 1
  private height = 1
  private dpr = 1
  private lens = { x: 0, y: 0, z: 1 }
  private anchor = { x: 0, y: 0 }
  private pending = 0
  private pulses: { x: number; z: number; at: number; amplitude: number }[] = []
  private dimples = Array.from({length:3},()=>({x:0,z:0,at:-10}))
  private readonly dimpleUniform = new Float32Array(9)
  private readonly pulsesUniform = new Float32Array(8 * 4)
  private readonly topPlanes = new Float32Array(9)
  private readonly velocity = 680
  /** Clicks on their way to each card: when the ring gets there, and from which side. */
  private kicks: { card: number; at: number; strength: number; lx: number; lz: number }[] = []
  /** The opening's one straight wave: where it starts, which way it runs, how fast, how long. */
  private sweeping: { ox: number; oz: number; dx: number; dz: number; at: number; speed: number; strength: number; until: number; reveal: boolean } | null = null
  private disposables: { dispose(): void }[] = []
  /** 0 at the surface, 1 in the deep: the water, the floor and the koi darken together. */
  deep = 0
  /** How much of the koi is still to be seen: it leaves into the dark. */
  koiFade = 1
  private blossom = new Blossom()
  private petalClear = (_x:number,_z:number)=>true

  constructor(canvas: HTMLCanvasElement, invalidate: () => void) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power', alpha: false })
    this.renderer.outputColorSpace = SRGBColorSpace
    this.renderer.setClearColor(new Color('#d9dfe1'))
    this.target.texture.colorSpace = SRGBColorSpace
    this.target.depthTexture = new DepthTexture(1, 1, UnsignedIntType)
    const lightQuad = new Mesh(new PlaneGeometry(2,2),this.lightMaterial)
    lightQuad.frustumCulled = false
    this.lightScene.add(lightQuad)
    this.disposables.push(this.target,this.lightField,this.lightMaterial,lightQuad.geometry)
    this.camera.layers.enableAll()

    const artwork = paintKoi()
    const blurred = document.createElement('canvas')
    blurred.width = artwork.width
    blurred.height = artwork.height
    const ctx = blurred.getContext('2d')!
    ctx.filter = 'blur(14px)'
    ctx.drawImage(artwork, 0, 0)

    const { uv, index } = koiStrip()
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(VERTICES * 3), 3))
    geometry.setAttribute('uv', new BufferAttribute(uv, 2))
    geometry.setIndex(index)
    this.disposables.push(geometry)
    const fishMesh = (canvas: HTMLCanvasElement, shadow: boolean) => {
      const map = new CanvasTexture(canvas)
      map.colorSpace = SRGBColorSpace
      const material = new MeshBasicMaterial({ map, transparent: true, depthWrite: false,
        side: DoubleSide, color: shadow ? 0x455462 : 0xf3f8fa })
      if (!shadow) {
        material.onBeforeCompile = shader => {
          shader.uniforms.noseLift = this.noseLift
          shader.vertexShader = 'uniform float noseLift;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
            #include <begin_vertex>
            float rise = noseLift * 26. * (1. - smoothstep(.04,.84,uv.x));
            transformed.xz += (cameraPosition.xz - position.xz) * rise / (cameraPosition.y + 26.);
            transformed.y += rise;
          `)
        }
      }
      const mesh = new Mesh(geometry, material)
      mesh.position.set(shadow ? 14 : 0, shadow ? FLOOR + .5 : KOI_DEPTH, shadow ? 12 : 0)
      mesh.frustumCulled = false
      mesh.layers.set(1)
      mesh.renderOrder = shadow ? 1 : 2
      this.scene.add(mesh)
      this.disposables.push(material, map)
      return mesh
    }
    this.koi = fishMesh(artwork, false)
    this.koiShadow = fishMesh(blurred, true)
    // The real koi, photographed from above, replaces the painted study once it arrives.
    const photo = new Image()
    photo.onload = () => {
      if (!this.koi) return
      const real = paintKoi(photo)
      const art = artwork.getContext('2d')!
      // The painted study left its own origin on this context.
      art.setTransform(1, 0, 0, 1, 0, 0)
      art.clearRect(0, 0, artwork.width, artwork.height)
      art.drawImage(real, 0, 0)
      ctx.clearRect(0, 0, blurred.width, blurred.height)
      ctx.drawImage(real, 0, 0)
      for (const mesh of [this.koi, this.koiShadow]) {
        const map = (mesh.material as MeshBasicMaterial).map
        if (map) map.needsUpdate = true
      }
      invalidate()
    }
    photo.src = '/koi-top.webp'
    this.scene.add(this.blossom.group)
  }

  /** The branch photo over a page rectangle, hanging a little above the water; its
   * shadow falls on the floor, down and to the right, as the light comes from the upper left. */
  setBlossom(x:number,y:number,w:number,h:number,clear:(x:number,z:number)=>boolean) {
    const scale=this.scaleAt(x+w*.5,y+h*.5), lift=34*scale
    const at=(dx:number,dy:number,level:number)=>[this.toWorld(x,y,level),this.toWorld(x+w,y,level),this.toWorld(x,y+h,level)]
      .map(p=>p.add(new Vector3(dx,0,dy))) as [Vector3,Vector3,Vector3]
    this.blossom.place(at(0,0,lift),at(16*scale,22*scale,FLOOR+1),scale)
    this.petalClear=clear
  }

  cardRims() {
    return this.cards.map(c=>{
      const lx=c.width*.17, lz=-c.depth*.5-3
      const p=new Vector3(c.group.position.x+lx*Math.cos(c.yaw)+lz*Math.sin(c.yaw),0,
        c.group.position.z-lx*Math.sin(c.yaw)+lz*Math.cos(c.yaw)).project(this.camera)
      const under=this.toWorld((p.x+1)*this.width/2,(1-p.y)*this.height/2,KOI_DEPTH)
      return {x:under.x,y:under.z}
    })
  }

  dimple(x:number,y:number,time:number){
    const p=this.toWorld(x,y)
    this.smallImpact(p.x,p.z,time)
  }
  private smallImpact(x:number,z:number,at:number){
    this.dimples.shift()
    this.dimples.push({x,z,at})
    this.dropWorld(x,z,.18)
  }

  private petalWater(x:number,z:number,t:number) {
    let level=this.field.sample(x,z)+1.05*Math.sin(x*.005+z*.004+t*1.03)+.64*Math.sin(x*-.003+z*.007-t*1.23)
    let dx=0,dz=0
    for(const p of this.pulses){
      const r=Math.hypot(x-p.x,z-p.z),front=r-(t-p.at)*this.velocity
      const width=(front>0?23:50)+Math.min(r*.012,13)
      const wave=18*p.amplitude*Math.exp(-.5*(front/width)**2)/Math.sqrt(1+r/380)
      level+=wave
      dx+=wave*5*(x-p.x)/Math.max(1,r);dz+=wave*5*(z-p.z)/Math.max(1,r)
    }
    return {level,dx,dz}
  }

  /** Lays the pond out under the page: `width` x `height` CSS pixels, looked at from above. */
  resize(width: number, height: number, anchorX: number, anchorY: number) {
    this.width = width
    this.height = height
    this.anchor = { x: anchorX, y: anchorY }
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    this.renderer.setPixelRatio(this.dpr)
    this.renderer.setSize(width, height, false)
    this.target.setSize(Math.round(width * this.dpr), Math.round(height * this.dpr))
    // Steeper on a phone, where the page is a tall column; one unit is a pixel at the middle.
    const pitch = (width > 760 ? 50 : 66) * Math.PI / 180
    const distance = height / (2 * Math.tan(15 * Math.PI / 180))
    const c = this.camera
    c.aspect = width / height
    c.position.set(0, Math.sin(pitch) * distance, Math.cos(pitch) * distance)
    c.lookAt(0, 0, 0)
    c.clearViewOffset()
    c.updateProjectionMatrix()
    c.updateMatrixWorld()

    const bed = [[0,0],[width,0],[0,height],[width,height]].map(([x,y])=>ndc(c,x,y,width,height,FLOOR))
    const bx=bed.map(p=>p.x), bz=bed.map(p=>p.z)
    this.lightMaterial.uniforms.lightBounds.value=[Math.min(...bx)-30,Math.min(...bz)-30,Math.max(...bx)+30,Math.max(...bz)+30]
    this.lightField.setSize(Math.ceil(width*.66),Math.ceil(height*.66))
    this.lightAt=-Infinity

    // The simulated water covers everything the camera can see, with a margin.
    // Reaching well above the page too: the opening's camera starts high.
    const corners = [[0, -height * .7], [width, -height * .7], [0, height], [width, height]].map(([x, y]) => ndc(c, x, y, width, height))
    const xs = corners.map(p => p.x), zs = corners.map(p => p.z)
    const margin = 90
    this.domain = [Math.min(...xs) - margin, Math.min(...zs) - margin, Math.max(...xs) + margin, Math.max(...zs) + margin]
    const span = Math.max(this.domain[2] - this.domain[0], this.domain[3] - this.domain[1])
    this.cell = Math.max(6, span / 340)
    const nx = Math.round((this.domain[2] - this.domain[0]) / this.cell) + 1
    const nz = Math.round((this.domain[3] - this.domain[1]) / this.cell) + 1
    this.ripples = new Ripples(nx, nz)
    this.heights?.dispose()
    this.field = new SurfaceField(nx, nz, this.domain)
    this.lastFieldTime = -1
    this.heights = new DataTexture(this.field.pixels, nx, nz, RGBAFormat)
    this.heights.minFilter = this.heights.magFilter = NearestFilter
    this.heights.needsUpdate = true

    const [x0, z0, x1, z1] = this.domain
    if (this.water) { this.scene.remove(this.water, this.floor); this.water.geometry.dispose(); this.floor.geometry.dispose() }
    const plane = (segmentsX: number, segmentsZ: number) => {
      const g = new PlaneGeometry(x1 - x0, z1 - z0, segmentsX, segmentsZ)
      g.rotateX(-Math.PI / 2)
      g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2)
      return g
    }
    const waterMaterial = this.water?.material ?? new ShaderMaterial({
      vertexShader: waterVertex, fragmentShader: waterFragment,
      uniforms: {
        dimples:{value:this.dimpleUniform}, sweepA: { value: [0, 0, 1, 0] }, sweepB: { value: [0, 0, 0, 0] },
        pulses: { value: this.pulsesUniform }, pulseCount: { value: 0 }, swellTime: { value: -1 }, waveSpeed: { value: this.velocity },
        topPlanes: { value: this.topPlanes }, wake: { value: [0, 0, 0, 0] },
        heights: { value: this.heights }, grid: { value: [nx, nz] },
        under: { value: this.target.texture }, bedDepth: { value: this.target.depthTexture }, clipRange: { value: [c.near, c.far] }, resolution: { value: [1, 1] },
        page: { value: [0, 0, 1, 1] }, title: { value: null }, titleRect: { value: [0, 0, 0, 0] }, titleAlpha: { value: 1 }, deep: { value: 0 },
        selfie: { value: null }, selfieOn: { value: [0, 1, 0] }, anchor: { value: [0, 0] },
        cards: { value: new Array(12).fill(0) }, yaws: { value: [1, 0, 1, 0, 1, 0] },
      },
    })
    const floorMaterial = this.floor?.material ?? new ShaderMaterial({
      vertexShader: floorVertex, fragmentShader: floorFragment,
      uniforms: { lightBounds:this.lightMaterial.uniforms.lightBounds, lightField:{value:this.lightField.texture}, deep: { value: 0 }, cards: { value: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, yaws: { value: [1, 0, 1, 0, 1, 0] },
        tint: { value: new Color('#dfe2e3') }, face0: { value: null }, face1: { value: null }, face2: { value: null } },
    })
    waterMaterial.uniforms.heights.value = this.heights
    waterMaterial.uniforms.grid.value = [nx, nz]
    waterMaterial.uniforms.anchor.value = [anchorX, anchorY]
    this.water = new Mesh(plane(nx - 1, nz - 1), waterMaterial)
    this.water.layers.set(2)
    this.water.renderOrder = 10
    this.floor = new Mesh(plane(1, 1), floorMaterial)
    this.floor.renderOrder = 1
    this.floor.position.y = FLOOR
    this.floor.layers.set(1)
    this.scene.add(this.water, this.floor)
    if (!this.disposables.includes(waterMaterial)) this.disposables.push(waterMaterial, floorMaterial)
  }

  /** The page point over a world point on the plane at the koi's depth. */
  koiOnPage(x: number, z: number) {
    this.camera.clearViewOffset()
    const p = new Vector3(x, KOI_DEPTH, z).project(this.camera)
    return { x: (p.x + 1) / 2 * this.width, y: (1 - p.y) / 2 * this.height }
  }
  /** Where on the water a page pixel is. */
  toWorld(x: number, y: number, level = 0) {
    this.camera.clearViewOffset()
    return ndc(this.camera, x, y, this.width, this.height, level)
  }
  /** World units per page pixel around a page point. */
  private scaleAt(x: number, y: number) {
    return this.toWorld(x - 50, y).distanceTo(this.toWorld(x + 50, y)) / 100
  }

  /** The koi's water, from page pixels into world units on the plane. */
  worldArea(a: Area): Area {
    const corners = [a.top, a.bottom].map(y => [this.toWorld(a.left, y, KOI_DEPTH), this.toWorld(a.right, y, KOI_DEPTH)])
    return {
      left: Math.max(corners[0][0].x, corners[1][0].x), right: Math.min(corners[0][1].x, corners[1][1].x),
      top: corners[0][0].z, bottom: corners[1][0].z,
      length: a.length * this.scaleAt(a.left, (a.top + a.bottom) / 2),
    }
  }

  /** A disturbance at a page pixel: a drop, a click, a finger trailing in the water. */
  drop(x: number, y: number, strength: number) {
    const p = this.toWorld(x, y)
    this.dropWorld(p.x, p.z, strength)
  }
  /** The same circular front travels through open water and onto each shelf.
   * Arrival is measured to the closest point on the rounded, rotated rim. */
  travellingRing(x: number, y: number, at: number, strength: number) {
    const p = this.toWorld(x, y)
    if (this.pulses.length >= 8) this.pulses.shift()
    this.pulses.push({ x: p.x, z: p.z, at, amplitude: strength })
    this.cards.forEach((c, i) => {
      if (!c.solid) return
      const dx = p.x - c.group.position.x, dz = p.z - c.group.position.z
      const cos = Math.cos(c.yaw), sin = Math.sin(c.yaw)
      const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos
      const radius = Math.min(25, c.width * .07)
      const qx = Math.abs(lx) - c.width / 2 + radius, qz = Math.abs(lz) - c.depth / 2 + radius
      const distance = Math.max(0, Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(0, Math.max(qx, qz)) - radius)
      const len = Math.hypot(lx, lz) || 1
      this.kicks.push({ card: i, at: at + distance / this.velocity, strength: strength / (1 + distance / 1050),
        lx: lx / len, lz: lz / len })
    })
  }
  /** A single straight wave that crosses the whole pond from a page point, in a page
   * direction, at a page speed. The water and every card answer the same front:
   * returns when the front reaches each card's nearest edge. */
  sweep(fromX: number, fromY: number, dirX: number, dirY: number, at: number, pxPerSecond: number, strength: number) {
    const o = this.toWorld(fromX, fromY), ahead = this.toWorld(fromX + dirX * 200, fromY + dirY * 200)
    let dx = ahead.x - o.x, dz = ahead.z - o.z
    const len = Math.hypot(dx, dz) || 1
    dx /= len; dz /= len
    const speed = pxPerSecond * len / 200
    // It runs until it has left the far side of the view.
    const far = Math.max(...[[0, 0], [this.width, 0], [0, this.height], [this.width, this.height]]
      .map(([x, y]) => { const p = this.toWorld(x, y); return (p.x - o.x) * dx + (p.z - o.z) * dz }))
    this.sweeping = { ox: o.x, oz: o.z, dx, dz, at, speed, strength, until: at + (far + 260) / speed, reveal: true }
    return this.cards.map((c, i) => {
      const cos = Math.cos(c.yaw), sin = Math.sin(c.yaw)
      // The wave's direction in the card's own frame; it comes from the opposite side.
      const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos
      const reach = Math.abs(lx) * c.width / 2 + Math.abs(lz) * c.depth / 2
      const along = (c.group.position.x - o.x) * dx + (c.group.position.z - o.z) * dz - reach
      const arrive = at + Math.max(0, along) / speed
      this.kicks.push({ card: i, at: arrive, strength: Math.min(1, strength) * .9, lx: -lx, lz: -lz })
      return arrive
    })
  }
  /** The opening as one ring: from a page point it spreads out over the whole pond,
   * and each card comes up as the ring reaches its nearest edge. Returns those times. */
  sweepRing(fromX: number, fromY: number, at: number, pxPerSecond: number, strength: number, reveal = true) {
    const o = this.toWorld(fromX, fromY)
    const speed = pxPerSecond * this.scaleAt(fromX, fromY)
    const far = Math.max(...[[0, 0], [this.width, 0], [0, this.height], [this.width, this.height]]
      .map(([x, y]) => { const p = this.toWorld(x, y); return Math.hypot(p.x - o.x, p.z - o.z) }))
    this.sweeping = { ox: o.x, oz: o.z, dx: 0, dz: 0, at, speed, strength, until: at + (far + 260) / speed, reveal }
    return this.cards.map((c, i) => {
      const dx = o.x - c.group.position.x, dz = o.z - c.group.position.z
      const cos = Math.cos(c.yaw), sin = Math.sin(c.yaw)
      const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos
      const radius = Math.min(25, c.width * .07)
      const qx = Math.abs(lx) - c.width / 2 + radius, qz = Math.abs(lz) - c.depth / 2 + radius
      const distance = Math.max(0, Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(0, Math.max(qx, qz)) - radius)
      const arrive = at + distance / speed
      const len = Math.hypot(lx, lz) || 1
      this.kicks.push({ card: i, at: arrive, strength: Math.min(1, strength) * .9, lx: lx / len, lz: lz / len })
      return arrive
    })
  }
  /** The opening is over (or skipped): every card is fully in view. */
  endSweep() { this.sweeping = null }
  dropWorld(x: number, z: number, strength: number) {
    if (!this.ripples) return
    const [x0, z0] = this.domain
    const s = Math.min(strength, 2.4)
    this.ripples.disturb((x - x0) / this.cell, (z - z0) / this.cell, -15 * s, 1.5 + s * 1.2)
  }

  /** The cards, read from the page: where each floats, how large, and what is on it. */
  setCards(tiles: HTMLElement[], stage: HTMLElement, row: boolean) {
    this.cards.forEach(card => {
      this.scene.remove(card.group)
      card.faceTexture.dispose()
      card.slab.geometry.dispose()
      card.slab.material.dispose()
    })
    this.ripples.blocked.fill(0)
    this.pulses.length = this.kicks.length = 0
    const yaws = row ? [7, 3, -7] : [3, -3, 2]
    this.cards = tiles.map((tile, i) => {
      const box = layoutBox(tile, stage)
      const center = this.toWorld(box.x + box.width / 2, box.y + box.height / 2 + (row && i === 1 ? -26 : 0))
      const s = this.scaleAt(box.x + box.width / 2, box.y + box.height / 2)
      const width = box.width * s * (row ? .96 : .95), depth = box.height * s * (row ? 1.04 : 1.02)
      const group = new Group()
      group.position.copy(center)
      const yaw = (yaws[i] ?? 0) * Math.PI / 180
      const faceTexture = new CanvasTexture(bakeFace(tile))
      faceTexture.colorSpace = SRGBColorSpace
      faceTexture.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
      faceTexture.minFilter = LinearMipmapLinearFilter
      faceTexture.magFilter = LinearFilter
      const slabMaterial = new ShaderMaterial({
        vertexShader: glassVertex, fragmentShader: glassFragment,
        uniforms: { artwork: { value: faceTexture }, size: { value: [width, depth] }, thickness: { value: SLAB }, alpha: { value: 1 },
          reveal: { value: [0, 0, 1, 0] }, revealAt: { value: 1e9 } },
      })
      const slab = new Mesh(slabGeometry(width, depth), slabMaterial)
      slab.position.y = FREEBOARD - SLAB
      group.add(slab)
      this.scene.add(group)
      // Vertical world motion projects differently near the camera and on phones.
      const rest = center.clone().project(this.camera)
      const raised = center.clone().add(new Vector3(0, 1, 0)).project(this.camera)
      const pixelLift = Math.max(.18, Math.abs(raised.y - rest.y) * this.height / 2)
      const card: Card = { group, slab, faceTexture, width, depth, yaw, pixelLift,
        y: 0, vy: 0, pitch: 0, vp: 0, roll: 0, vr: 0, press: 0, solid: false }
      group.rotation.y = yaw
      return card
    })
    const floor = this.floor.material.uniforms
    this.cards.forEach((c, i) => { floor['face' + i].value = c.faceTexture })
    this.field.prepare(this.cards)
    this.lastFieldTime = -1
    floor.yaws.value = this.cards.flatMap(c => [Math.cos(c.yaw), Math.sin(c.yaw)]).concat([1, 0, 1, 0, 1, 0]).slice(0, 6)
    this.water.material.uniforms.yaws.value = floor.yaws.value
  }

  // The interior reflects arriving waves. Leave a shallow shelf for run-up inside the rim.
  private block(card: Card, on: boolean) {
    const r = this.ripples
    card.solid = on
    if (!r) return
    const [x0, z0] = this.domain
    const cos = Math.cos(card.yaw), sin = Math.sin(card.yaw)
    const reach = Math.hypot(card.width, card.depth) / 2 / this.cell + 2
    const gx = (card.group.position.x - x0) / this.cell, gz = (card.group.position.z - z0) / this.cell
    for (let z = Math.floor(gz - reach); z <= Math.ceil(gz + reach); z++) {
      for (let x = Math.floor(gx - reach); x <= Math.ceil(gx + reach); x++) {
        if (x < 1 || z < 1 || x >= r.nx - 1 || z >= r.nz - 1) continue
        const dx = (x - gx) * this.cell, dz = (z - gz) * this.cell
        const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos
        if (Math.abs(lx) < card.width / 2 - 65 && Math.abs(lz) < card.depth / 2 - 65) r.blocked[z * r.nx + x] = on ? 1 : 0
      }
    }
  }

  /** The name, painted once, to be mirrored in the water. */
  setTitle(canvas: HTMLCanvasElement, rect: { x: number; y: number; width: number; height: number }) {
    this.titleTexture?.dispose()
    this.titleTexture = new CanvasTexture(canvas)
    this.titleTexture.flipY = false
    // Sampled inside a branch in the shader, where mip selection breaks at the branch's
    // edge and draws a faint box around the reflection. One level only.
    this.titleTexture.generateMipmaps = false
    this.titleTexture.minFilter = LinearFilter
    const u = this.water.material.uniforms
    u.title.value = this.titleTexture
    u.titleRect.value = [rect.x, rect.y + rect.height * .815, rect.width, rect.height]
  }

  /** How far the name has come up out of the water, for its reflection. */
  setTitleAlpha(alpha: number) { if (this.water) this.water.material.uniforms.titleAlpha.value = alpha }

  setSelfie(video: HTMLVideoElement | null) {
    if (video) {
      this.selfieVideo = video
      this.selfieTexture?.dispose()
      this.selfieTexture = new Texture(video)
      this.selfieTexture.flipY = false
      this.selfieTexture.colorSpace = SRGBColorSpace
      this.water.material.uniforms.selfie.value = this.selfieTexture
    }
    this.selfieTarget = video ? 1 : 0
  }

  /** Where the camera looks, as the 2D opening frames it: an offset and a zoom about the anchor. */
  setCamera(x: number, y: number, zoom: number) { this.lens = { x, y, z: zoom } }

  private corner(card: Card, u: number, v: number, out: number[]) {
    const p = new Vector3((u - .5) * card.width, FREEBOARD + .3, (v - .5) * card.depth).applyMatrix4(card.group.matrixWorld)
    p.project(this.camera)
    out.push((p.x + 1) / 2 * this.width, (1 - p.y) / 2 * this.height)
  }

  /** Steps the water, floats the cards, draws. Returns each card's face as four page points. */
  render(time: number, dt: number, states: CardState[], fish: FishPose | null, still: boolean) {
    const r = this.ripples
    this.fieldDirty ||= r.remaining > 0
    this.pending = Math.min(this.pending + dt, STEP * 3)
    while (this.pending >= STEP) { r.step(); this.pending -= STEP }
    this.cards.forEach((c, i) => {
      const solid = (states[i]?.alpha ?? 1) > .2
      if (solid !== c.solid) { this.block(c, solid); this.fieldDirty = true }
    })
    if (this.lastFieldTime < 0 || (this.fieldDirty && time - this.lastFieldTime >= 1 / 32)) {
      this.field.update(r.h, this.cards, still)
      this.heights.needsUpdate = true
      this.fieldDirty = false
      this.lastFieldTime = time
    }

    this.water.material.uniforms.swellTime.value = still ? -1 : time
    if (still) this.pulses.length = this.kicks.length = 0
    this.kicks = this.kicks.filter(k => time - k.at < 2.25)
    this.pulses = this.pulses.filter(p => time - p.at < 4)
    this.pulses.forEach((p, i) => this.pulsesUniform.set([p.x, p.z, time - p.at, p.amplitude], 4 * i))
    this.water.material.uniforms.pulseCount.value = this.pulses.length
    const sw = this.sweeping
    if (sw && (still || time > sw.until)) this.sweeping = null
    const front = this.sweeping && sw!.reveal ? (time - sw!.at) * sw!.speed : 1e9
    if (this.sweeping) {
      // Swells in over its first fifth of a second, fades as it leaves the view.
      const age = time - sw!.at, left = sw!.until - time
      const swell = Math.min(1, Math.max(0, age / .2)) * Math.min(1, left / .5)
      this.water.material.uniforms.sweepA.value = [sw!.ox, sw!.oz, sw!.dx, sw!.dz]
      this.water.material.uniforms.sweepB.value = [age, sw!.speed, sw!.strength * swell, sw!.dx || sw!.dz ? 0 : 1]
    } else this.water.material.uniforms.sweepB.value = [0, 0, 0, 0]
    const sample = (x: number, z: number) => this.field.sample(x, z)
    const quads: number[][] = []
    const k = Math.min(dt, .05)
    this.camera.clearViewOffset()
    this.cards.forEach((card, i) => {
      const s = states[i] ?? { alpha: 1, lift: 0, held: false }
      const g = card.group
      const cos = Math.cos(card.yaw), sin = Math.sin(card.yaw)
      // Buoyancy: the water just outside each rim, and the swell under it.
      const at = (lx: number, lz: number) => {
        const x = g.position.x + lx * cos + lz * sin, z = g.position.z - lx * sin + lz * cos
        return sample(x, z)
      }
      const w = card.width / 2 + this.cell * 1.5, d = card.depth / 2 + this.cell * 1.5
      const left = at(-w, 0), right = at(w, 0), near = at(0, d), far = at(0, -d)
      const heave = Math.tanh((left + right + near + far) / 16) * 1.25
      const pitch = Math.atan((near - far) / (2 * d)) * .42
      const roll = Math.atan((right - left) / (2 * w)) * .42
      card.press += ((s.held ? 1 : 0) - card.press) * (1 - Math.exp(-k * 9))
      const goal = heave + s.lift - 4 * card.press
      card.vy += ((goal - card.y) * 60 - 7 * card.vy) * k
      card.vp += ((pitch - card.pitch) * 50 - 6 * card.vp) * k
      card.vr += ((roll - card.roll) * 50 - 6 * card.vr) * k
      card.y += card.vy * k
      card.pitch += card.vp * k
      card.roll += card.vr * k
      const phase = time * 2 * Math.PI / (5.1 + i * .68) + i * 2.17
      const swell = still ? 0 : 1
      let y = card.y + swell * 1.3 * Math.sin(phase) / card.pixelLift
      let pitchAngle = -card.pitch + swell * .005 * Math.sin(phase + 1.4)
      let rollAngle = card.roll + swell * .004 * Math.cos(phase - .6)
      let dip = 0, tipX = 0, tipZ = 0
      for (const kick of this.kicks) {
        const age = time - kick.at
        if (kick.card !== i || age < 0) continue
        // Torque starts at first contact; the centre follows as the rim loads.
        const tip = .026 * kick.strength * Math.exp(-1.7 * age) * Math.sin(5.6 * age)
        tipX += tip * kick.lz
        tipZ -= tip * kick.lx
        const lag = Math.max(0, age - .09)
        dip -= 9 * kick.strength * Math.exp(-1.8 * lag) * Math.sin(5.6 * lag)
      }
      y += Math.max(-19, Math.min(19, dip)) / card.pixelLift
      pitchAngle += Math.max(-.07, Math.min(.07, tipX))
      rollAngle += Math.max(-.07, Math.min(.07, tipZ))
      g.position.y = y
      g.rotation.set(pitchAngle, card.yaw, rollAngle, 'YXZ')
      // Local top plane including the card's actual pitch and roll.
      this.topPlanes.set([FREEBOARD + y + .3, Math.tan(rollAngle) / Math.cos(pitchAngle), -Math.tan(pitchAngle)], i * 3)
      g.visible = s.alpha > .01
      card.slab.material.uniforms.alpha.value = s.alpha
      // The wave uncovers the card as its crest crosses it.
      card.slab.material.uniforms.reveal.value = sw && sw.reveal ? [sw.ox, sw.oz, sw.dx, sw.dz] : [0, 0, 1, 0]
      card.slab.material.uniforms.revealAt.value = front
      card.slab.material.transparent = s.alpha < .999 || front < 1e8
      g.updateMatrixWorld()
      const quad: number[] = []
      this.corner(card, 0, 0, quad); this.corner(card, 1, 0, quad); this.corner(card, 1, 1, quad); this.corner(card, 0, 1, quad)
      quads.push(quad)
    })

    // Only cards that have come up have rims in the water and shadows on the floor.
    const rims = this.floor.material.uniforms.cards.value as number[]
    this.cards.forEach((card, i) => {
      rims[i * 4] = card.group.position.x
      rims[i * 4 + 1] = card.group.position.z
      rims[i * 4 + 2] = card.solid ? card.width / 2 : 0
      rims[i * 4 + 3] = card.solid ? card.depth / 2 : 0
    })
    this.water.material.uniforms.cards.value = rims

    // The koi swims in world coordinates on the plane; its strip lies at its depth.
    this.koi.visible = this.koiShadow.visible = !!fish
    if (fish) {
      const positions = this.koi.geometry.getAttribute('position') as BufferAttribute
      positions.copyArray(fish.mesh)
      positions.needsUpdate = true
      this.noseLift.value = fish.noseLift
      // Diving, it goes down toward the floor: smaller, bluer, fainter, meeting its shadow.
      const sink = fish.sink * fish.sink * (3 - 2 * fish.sink)
      this.koi.position.y = KOI_DEPTH - 15 * sink
      this.koiShadow.position.set(14 * (1 - sink), FLOOR + .5, 12 * (1 - sink))
      const seen = fish.opacity * this.koiFade * (1 - .9 * sink)
      const koi = this.koi.material as MeshBasicMaterial
      koi.opacity = .91 * seen
      // Lower in the dark water, the koi loses its colour before it is gone.
      const dim = Math.min(1, this.deep + .55 * sink)
      koi.color.setRGB(.953 - .62 * dim, .973 - .56 * dim, .98 - .45 * dim)
      ;(this.koiShadow.material as MeshBasicMaterial).opacity = .18 * fish.opacity * this.koiFade * (1 - this.deep) * (1 - .6 * sink)
      this.water.material.uniforms.wake.value = this.koiFade > .05 && sink < .5 ? fish.wake : [0, 0, 0, 0]
      this.koi.visible = this.koiShadow.visible = seen > .005
    }
    this.water.material.uniforms.deep.value = this.deep
    this.floor.material.uniforms.deep.value = this.deep
    this.blossom.update(time, Math.min(dt,.1), this.deep, still,
      (x,z)=>this.petalWater(x,z,time), this.petalClear, (x,z)=>this.smallImpact(x,z,time))
    this.dimples.forEach((p,i)=>this.dimpleUniform.set([p.x,p.z,still?-1:time-p.at],i*3))

    // The visitor's reflection fades in and out.
    const gap = this.selfieTarget - this.selfieMix
    this.selfieMix += still ? gap : Math.sign(gap) * Math.min(dt * 1.1, Math.abs(gap))
    const video = this.selfieVideo
    const u = this.water.material.uniforms
    if (video && video.readyState >= 2 && this.selfieMix > 0) {
      this.selfieTexture!.needsUpdate = true
      const m = this.selfieMix
      u.selfieOn.value = [m * m * (3 - 2 * m), video.videoWidth / video.videoHeight, 0]
    } else u.selfieOn.value = [0, 1, 0]
    if (this.selfieMix === 0 && this.selfieTarget === 0) this.selfieVideo = null

    // The opening's camera, as a crop of the full view: the same zoom the HTML gets.
    const { x, y, z } = this.lens
    const ox = this.anchor.x + x - this.anchor.x / z, oy = this.anchor.y + y - this.anchor.y / z
    if (z !== 1 || x || y) this.camera.setViewOffset(this.width, this.height, ox, oy, this.width / z, this.height / z)
    this.camera.updateProjectionMatrix()
    // Under reduced motion the light holds still, like a photograph of the pool.
    if (time-this.lightAt>=1/30) {
      this.lightAt=time
      this.lightMaterial.uniforms.time.value=still?12:time
      this.camera.layers.set(0)
      this.renderer.setRenderTarget(this.lightField)
      this.renderer.render(this.lightScene,this.camera)
    }
    u.resolution.value = [this.width * this.dpr, this.height * this.dpr]
    u.page.value = [ox, oy, 1 / (this.dpr * z), 1 / (this.dpr * z)]

    // The floor, the koi and the cards' undersides, as seen through the water...
    this.camera.layers.set(1)
    this.camera.layers.enable(0)
    this.renderer.setRenderTarget(this.target)
    this.renderer.render(this.scene, this.camera)
    // ...then the cards and the surface over all of it.
    this.renderer.setRenderTarget(null)
    this.camera.layers.set(2)
    this.renderer.render(this.scene, this.camera)
    // The branch hangs in the air and the petals lie on the water: both over the surface.
    if (this.blossom.group.visible) {
      this.camera.layers.set(3)
      const clear = this.renderer.autoClear
      this.renderer.autoClear = false
      this.renderer.render(this.scene, this.camera)
      this.renderer.autoClear = clear
    }
    this.camera.clearViewOffset()
    return quads
  }

  dispose() {
    this.cards.forEach(card => {
      card.slab.geometry.dispose(); card.faceTexture.dispose()
      card.slab.material.dispose()
    })
    this.water?.geometry.dispose()
    this.floor?.geometry.dispose()
    this.heights?.dispose()
    this.titleTexture?.dispose()
    this.selfieTexture?.dispose()
    this.disposables.forEach(d => d.dispose())
    this.blossom.dispose()
    this.renderer.dispose()
  }
}

// A slab of glass: rounded corners seen from above, straight sides, a small bevel
// on its top and bottom edges, so the waterline meets a wall and not a curve.
function slabGeometry(width: number, depth: number) {
  const r = Math.min(25, width * .07), bevel = 6
  const w = width / 2 - bevel, d = depth / 2 - bevel, c = r - bevel
  const shape = new Shape()
  shape.moveTo(-w + c, -d)
  shape.lineTo(w - c, -d); shape.quadraticCurveTo(w, -d, w, -d + c)
  shape.lineTo(w, d - c); shape.quadraticCurveTo(w, d, w - c, d)
  shape.lineTo(-w + c, d); shape.quadraticCurveTo(-w, d, -w, d - c)
  shape.lineTo(-w, -d + c); shape.quadraticCurveTo(-w, -d, -w + c, -d)
  const g = new ExtrudeGeometry(shape, { depth: SLAB - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10 })
  // Extruded along z; stand it up so it runs from 0 to SLAB in y.
  g.rotateX(-Math.PI / 2)
  g.translate(0, bevel, 0)
  return g
}

// The card's top face as it looks on the page: frosted glass, the device, the caption.
function bakeFace(tile: HTMLElement) {
  const scale = 3
  const w = tile.offsetWidth, h = tile.offsetHeight
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  const glass = ctx.createLinearGradient(0, 0, w * .42, h)
  glass.addColorStop(0, '#f6f6f7')
  glass.addColorStop(.53, '#f0f0f2')
  glass.addColorStop(1, '#e9eaec')
  ctx.fillStyle = glass
  ctx.fillRect(0, 0, w, h)
  const img = tile.querySelector('img')
  if (img?.complete && img.naturalWidth && img.parentElement) {
    const frame = layoutBox(img.parentElement, tile)
    const s = Math.min(frame.width / img.naturalWidth, frame.height / img.naturalHeight)
    const iw = img.naturalWidth * s, ih = img.naturalHeight * s
    ctx.drawImage(img, frame.x + (frame.width - iw) / 2, frame.y + (frame.height - ih) / 2, iw, ih)
  }
  tile.querySelector('h2')?.parentElement?.querySelectorAll<HTMLElement>(':scope > *').forEach(node => paintText(ctx, node, tile))
  return canvas
}

/** The name, painted once for its reflection. */
export function bakeTitle(title: HTMLElement, stage: HTMLElement) {
  const box = layoutBox(title, stage)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(box.width * 2)
  canvas.height = Math.round(box.height * 2)
  const ctx = canvas.getContext('2d')!
  ctx.scale(2, 2)
  ctx.translate(-box.x, -box.y)
  title.querySelectorAll<HTMLElement>('.line').forEach(line => paintText(ctx, line, stage, true))
  return { canvas, rect: box }
}

/** The CSS transform that lays a box of `w` x `h` over four page points (a homography). */
export function overlay(quad: number[], w: number, h: number, left: number, top: number) {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = quad.map((v, i) => v - (i % 2 ? top : left))
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3
  let a, b, c, d, e, f, g, k
  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) {
    a = x1 - x0; b = x2 - x1; c = x0; d = y1 - y0; e = y2 - y1; f = y0; g = 0; k = 0
  } else {
    const den = dx1 * dy2 - dx2 * dy1
    g = (dx3 * dy2 - dx2 * dy3) / den
    k = (dx1 * dy3 - dx3 * dy1) / den
    a = x1 - x0 + g * x1; b = x3 - x0 + k * x3; c = x0
    d = y1 - y0 + g * y1; e = y3 - y0 + k * y3; f = y0
  }
  const m = [a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, c, f, 0, 1]
  return `matrix3d(${m.map(v => +v.toFixed(8)).join(',')})`
}
