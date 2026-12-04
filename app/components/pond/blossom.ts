import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Texture,
  Vector3,
} from 'three'

const tau = Math.PI * 2
type FloatPetal = {
  mesh: Mesh
  origin: Vector3
  wind: number
  /** Which way the breeze carries it, how far it is blown falling, how fast it drifts afloat. */
  dir: number
  reach: number
  pace: number
  born: number
  land: number
  life: number
  x: number
  z: number
  angle: number
}
// Flowers in the photograph that petals let go from (image u, v; v down from the top).
const BLOOMS: [number, number][] = [[0.75, 0.496], [0.634, 0.745], [0.719, 0.754], [0.569, 0.85], [0.632, 0.575], [0.686, 0.882],
  [0.586, 0.753], [0.316, 0.561], [0.641, 0.607], [0.605, 0.781], [0.335, 0.458], [0.597, 0.807], [0.726, 0.569], [0.516, 0.761],
  [0.761, 0.736], [0.532, 0.861], [0.383, 0.55], [0.786, 0.644], [0.656, 0.585], [0.799, 0.689], [0.721, 0.903], [0.509, 0.85],
  [0.485, 0.745], [0.354, 0.488], [0.529, 0.762], [0.545, 0.797], [0.434, 0.642], [0.449, 0.721], [0.342, 0.478], [0.385, 0.294],
  [0.367, 0.358], [0.672, 0.582], [0.266, 0.244], [0.453, 0.674], [0.691, 0.572], [0.76, 0.885], [0.779, 0.893], [0.435, 0.719],
  [0.402, 0.658], [0.714, 0.588], [0.598, 0.749], [0.467, 0.766], [0.33, 0.495]]
/** Width over height of public/sakura-branch.webp; how much of its left side is kept off-screen
 * (the cut base and more, for a closer view); how much of its top runs up past the header. */
export const BRANCH_ASPECT = 1.0876
export const BRANCH_HIDDEN = 0.33
export const BRANCH_RAISE = 0.3

// The branch is a real photograph (CC0, Simon Launay, Wikimedia Commons), keyed off its sky.
// It hangs in the air over the pond, bending in the wind more toward its tips; its blurred
// silhouette falls on the floor of the pond and moves with it.
const swayVertex = `
uniform vec3 o, U, V; uniform float time, size;
varying vec2 st;
void main(){
  st = vec2(uv.x, 1. - uv.y);
  vec3 p = o + U * st.x + V * st.y;
  float reach = smoothstep(.18, 1., st.x); reach *= reach;
  float gust = .65 * sin(time * .83 + st.x * 2.3 + st.y * 1.1) + .3 * sin(time * 1.71 + st.x * 4.7 - st.y * 2.);
  float flutter = .12 * sin(time * 3.1 + st.x * 19. + st.y * 23.) * reach;
  p.x += (gust * .010 + flutter * .004) * reach * size;
  p.z += (.008 * sin(time * .61 + st.x * 1.7) + flutter * .004) * reach * size;
  p.y += gust * .018 * reach * size;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`

function sakuraPetal() {
  const p: number[] = [],
    uv: number[] = [],
    idx: number[] = []
  // A cupped lamina with a cleft at its broad outer edge and a pinched base.
  for (let i = 0; i <= 8; i++)
    for (let j = 0; j <= 8; j++) {
      const u = i / 8,
        v = (j - 4) / 4
      const width = Math.sin(Math.PI * u ** 1.25 * 0.95) ** 0.78 * 1.97 + 0.075
      const notch = 0.78 * Math.exp((-v * v) / 0.037) * u ** 7
      p.push(
        v * width,
        0.24 * u + (0.69 * v * v + 0.29) * u ** 1.25,
        0.3 + 4.9 * u - notch - 0.65 * v * v * u ** 4,
      )
      uv.push(v * 0.5 + 0.5, u)
      const k = i * 9 + j
      if (i < 8 && j < 8) idx.push(k, k + 9, k + 1, k + 9, k + 10, k + 1)
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function organicMaterial(kind: 'petal' | 'bark' | 'bud' | 'pollen') {
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: { fade: { value: 1 } },
    transparent: true,
    vertexShader: `
      varying vec2 st; varying vec3 n; varying float tone;
      void main(){vec4 p=vec4(position,1.);vec3 norm=normal; tone=.5;
        #ifdef USE_INSTANCING
        p=instanceMatrix*p; norm=mat3(instanceMatrix)*norm; tone=fract(instanceMatrix[3].x*.782);
        #endif
        st=uv;n=normalize(mat3(modelMatrix)*norm);
        gl_Position=projectionMatrix*modelViewMatrix*p;
      }`,
    fragmentShader: `
      varying vec2 st; varying vec3 n; varying float tone; uniform float fade;
      void main(){float light=dot(normalize(n),normalize(vec3(-.48,.86,-.18)));
      vec3 c;
      ${
        kind === 'petal'
          ? `
        float v=(st.x-.5)*2.;
        float vein=pow(.5+.5*cos((v*(4.1+.9*st.y)+.13*sin(st.y*6.+v))*6.28),12.);
        float flush=exp(-st.y*3.8)*(.71+.26*vein)+.10*vein*(1.-st.y);
        c=mix(mix(vec3(.98,.80,.82),vec3(1.,.95,.94),tone),vec3(.64,.16,.27),flush);
        c*=.84+.16*abs(light); c+=.028*pow(st.y,4.);
      `
          : kind === 'bark'
            ? `
        float grain=sin(st.x*67.+sin(st.y*33.)*1.8)+.55*sin(st.x*137.+st.y*15.);
        float lenticel=smoothstep(.86,.98,sin(st.y*175.+sin(st.x*17.)*.9))*smoothstep(.18,.9,sin(st.x*29.+st.y*2.));
        c=(vec3(.23,.151,.135)+.023*grain+.082*lenticel)*(.71+.34*light);
      `
            : kind === 'bud'
              ? `c=mix(vec3(.43,.14,.20),vec3(.98,.59,.65),smoothstep(.13,.87,st.y))*(.9+.1*light);`
              : `c=vec3(.96,.73,.39)*(.9+.1*light);`
      }
      gl_FragColor=vec4(c,fade);
    }`,
  })
}

export class Blossom {
  readonly group = new Group()
  private grid = new PlaneGeometry(1, 1, 36, 36)
  private crownMat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: { map: { value: null as Texture | null }, o: { value: new Vector3() }, U: { value: new Vector3() },
      V: { value: new Vector3() }, time: { value: 0 }, size: { value: 1 }, fade: { value: 0 } },
    vertexShader: swayVertex,
    // The photo's own sRGB values go straight to the screen.
    fragmentShader: `uniform sampler2D map; uniform float fade; varying vec2 st;
      void main(){ vec4 c = texture2D(map, vec2(st.x, 1. - st.y)); gl_FragColor = vec4(c.rgb, c.a * fade); }`,
  })
  private shadowMat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { map: { value: null as Texture | null }, o: { value: new Vector3() }, U: { value: new Vector3() },
      V: { value: new Vector3() }, time: { value: 0 }, size: { value: 1 }, fade: { value: 0 } },
    vertexShader: swayVertex,
    fragmentShader: `uniform sampler2D map; uniform float fade; varying vec2 st;
      void main(){ float a = texture2D(map, vec2(st.x, 1. - st.y)).a; gl_FragColor = vec4(.16, .21, .26, a * .24 * fade); }`,
  })
  private crown = new Mesh(this.grid, this.crownMat)
  private shadow = new Mesh(this.grid, this.shadowMat)
  private points: Vector3[] = []
  private petals: FloatPetal[] = []
  private petal = sakuraPetal()
  private petalMat = organicMaterial('petal')
  private resources: { dispose: () => void }[] = [this.petal, this.petalMat, this.grid, this.crownMat, this.shadowMat]
  private next = 6 + Math.random() * 6
  private scale = 1
  private petalSize = 1
  private ready = false
  private placed = false
  constructor() {
    for (const m of [this.crown, this.shadow]) m.frustumCulled = false
    // Over the water, after the surface; the shadow lies on the floor, seen through it.
    this.crown.layers.set(3)
    this.shadow.layers.set(1)
    this.shadow.renderOrder = 1
    this.crown.renderOrder = 4
    this.group.add(this.shadow, this.crown)
    const photo = new Image()
    photo.decoding = 'async'
    photo.onload = () => {
      const map = new Texture(photo)
      map.anisotropy = 8
      map.needsUpdate = true
      // A softer copy for the shadow.
      const soft = document.createElement('canvas')
      soft.width = 360
      soft.height = Math.round(360 / BRANCH_ASPECT)
      const c = soft.getContext('2d')!
      c.filter = 'blur(6px)'
      c.drawImage(photo, 0, 0, soft.width, soft.height)
      const blur = new Texture(soft)
      blur.needsUpdate = true
      this.crownMat.uniforms.map.value = map
      this.shadowMat.uniforms.map.value = blur
      this.resources.push(map, blur)
      this.ready = true
    }
    photo.src = '/sakura-branch.webp'
  }
  /** The photo's corners in the world: top-left, top-right and bottom-left in the air, and
   * the same on the floor for the shadow. `scale` is world units per page pixel there. */
  place(air: [Vector3, Vector3, Vector3], floor: [Vector3, Vector3, Vector3], scale: number) {
    const set = (m: ShaderMaterial, [tl, tr, bl]: [Vector3, Vector3, Vector3]) => {
      m.uniforms.o.value.copy(tl)
      m.uniforms.U.value.subVectors(tr, tl)
      m.uniforms.V.value.subVectors(bl, tl)
      m.uniforms.size.value = tr.distanceTo(tl)
    }
    set(this.crownMat, air)
    set(this.shadowMat, floor)
    const [tl, tr, bl] = air
    this.points = BLOOMS.filter(([u, v]) => u > BRANCH_HIDDEN + 0.04 && v > BRANCH_RAISE * 0.5).map(([u, v]) =>
      tl.clone().addScaledVector(new Vector3().subVectors(tr, tl), u).addScaledVector(new Vector3().subVectors(bl, tl), v))
    this.scale = scale * 1.3
    this.petalSize = scale * 2.7
    this.placed = true
    this.clearPetals()
  }
  private clearPetals() {
    for (const p of this.petals) {
      this.group.remove(p.mesh)
      ;(p.mesh.material as ShaderMaterial).dispose()
    }
    this.petals = []
  }
  private release(time: number) {
    const origin = this.points[Math.floor(Math.random() * this.points.length)].clone()
    const mesh = new Mesh(this.petal, this.petalMat.clone())
    mesh.layers.set(3)
    mesh.renderOrder = 5
    this.group.add(mesh)
    this.petals.push({
      mesh,
      origin,
      wind: Math.random() * tau,
      // Out from the corner, across the pond: anywhere from along the top to straight down.
      dir: 0.05 + Math.random() * 1.35,
      reach: 55 + Math.random() * 130,
      pace: 4.5 + Math.random() * 4.5,
      born: time,
      land: 2.6 + Math.random() * 1.6,
      life: 34 + Math.random() * 26,
      x: origin.x,
      z: origin.z,
      angle: Math.random() * tau,
    })
  }
  update(
    time: number,
    dt: number,
    deep: number,
    still: boolean,
    water: (x: number, z: number) => { level: number; dx: number; dz: number },
    safe: (x: number, z: number) => boolean,
    impact: (x: number, z: number) => void,
  ) {
    const alpha = Math.max(0, 1 - deep * 2) * (this.ready ? 1 : 0)
    this.group.visible = this.placed && alpha > 0.005
    if (!this.group.visible) return
    const s = this.scale,
      t = still ? 0 : time
    for (const m of [this.crownMat, this.shadowMat]) {
      m.uniforms.time.value = t
      m.uniforms.fade.value = alpha
    }
    if (!still && deep === 0 && time >= this.next) {
      this.next = time + 6 + Math.random() * 6
      const count = Math.random() < 0.26 ? 2 + (Math.random() < 0.25 ? 1 : 0) : 1
      for (let i = 0; i < count && this.petals.length < 9 && this.points.length; i++) this.release(time + i * 0.29)
    }
    for (let i = this.petals.length - 1; i >= 0; i--) {
      const p = this.petals[i],
        age = time - p.born,
        afloat = age - p.land
      if (afloat >= p.life) {
        this.group.remove(p.mesh)
        ;(p.mesh.material as ShaderMaterial).dispose()
        this.petals.splice(i, 1)
        continue
      }
      p.mesh.visible = age >= 0
      if (age < 0) continue
      const grounded = p.mesh.userData.afloat === true
      const f = Math.min(1, age / p.land)
      let y = 0
      if (!grounded) {
        const blown = p.reach * (f * (2 - f))
        p.x = p.origin.x + s * (blown * Math.cos(p.dir) + 6 * Math.sin(f * 8 + p.wind) * Math.sin(Math.PI * f))
        p.z = p.origin.z + s * (blown * Math.sin(p.dir) + 4 * Math.sin(f * 7 + p.wind) * Math.sin(Math.PI * f))
        y = p.origin.y * (1 - f ** 1.2)
        p.mesh.rotation.set(
          0.82 * Math.sin(7 * f + p.wind) * (1 - f),
          p.angle + 1.9 * f,
          1.3 * Math.sin(9 * f) * (1 - f),
        )
        if (f === 1) {
          p.mesh.userData.afloat = true
          if (safe(p.x, p.z))
            impact(p.x, p.z)
        }
      }
      const x = p.x,
        z = p.z
      const w = water(x, z)
      if (grounded) {
        // A slow current, its heading wandering a little, so each petal finds its own way.
        const heading = p.dir + 0.45 * Math.sin(t * 0.07 + p.wind)
        const dx = (p.pace * s * Math.cos(heading) + 0.7 * s * Math.cos(t * 0.19 + p.wind) + w.dx) * dt,
          dz = (p.pace * s * Math.sin(heading) + 0.6 * s * Math.sin(t * 0.28 + p.wind) + w.dz) * dt
        if (safe(x + dx, z + dz)) {
          p.x += dx
          p.z += dz
        } else if (safe(x, z + dz)) p.z += dz
        else if (safe(x + dx, z)) p.x += dx
        p.mesh.rotation.set(
          0.13 * Math.sin(t + p.wind),
          p.angle + 1.9 + afloat * 0.037,
          0.12 * Math.cos(t * 0.8),
        )
      }
      p.mesh.visible = p.mesh.visible && safe(x, z)
      p.mesh.position.set(p.x, y + w.level * f + 0.64 - 34 * deep, p.z)
      p.mesh.scale.setScalar(this.petalSize)
      ;(p.mesh.material as ShaderMaterial).uniforms.fade.value = alpha * Math.min(1, (p.life - afloat) / 3)
    }
  }
  dispose() {
    this.clearPetals()
    this.resources.forEach((r) => r.dispose())
  }
}
