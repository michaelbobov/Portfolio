import { paintKoi } from './koi'
import {
  BufferAttribute,
  CanvasTexture,
  SRGBColorSpace,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'

const vertex = `varying vec2 coord;
void main(){ coord=uv; gl_Position=vec4(position.xy, .99, 1.); }`

// Project each sample along the fan back to the moving patch of sunlight.
const shafts = `
float shaftLight(vec2 p, float t) {
  float u = (p.x-.76+.32*p.y)/(1.+.72*p.y);
  u += .037*sin(t*.19)+.016*sin(t*.32+2.*p.y);
  float broad = exp(-17.*u*u);
  float ribs = .5+.5*cos(36.*u+2.3*sin(15.*u-t*.23));
  float fine = .5+.5*cos(107.*u+1.5*sin(31.*u+t*.44));
  float flicker = sin(83.*u+t*1.6)*sin(52.*u-t*.91)*exp(-7.*p.y);
  return broad*(.12+.72*ribs*ribs+.21*fine*fine*ribs)*(.88+.12*sin(.52*t+19.*u)+.09*flicker)*exp(-2.65*p.y);
}
`

// Screen-space height of the waterline as the lens crosses it. The ocean,
// particles and guide all meet the pond at the same moving boundary.
const waterline = `
uniform vec3 extent;
uniform float crossing, clock;
float signedWaterline(vec2 p) {
  float roll=.036*sin(5.1*p.x+clock*.65)+.014*sin(14.*p.x-clock*.81);
  return p.y - (1.12-1.26*crossing+roll+.055*(p.x-.5));
}
float coverage(vec2 p) { return crossing>=1. ? 1. : smoothstep(-.015,.017,signedWaterline(p)); }
vec2 screenPoint(){return vec2(gl_FragCoord.x/extent.x,(extent.y-gl_FragCoord.y)/extent.z);}
`

// The illuminated ceiling compresses in perspective. The scattered light beneath
// it has a much longer extinction distance than the fine detail of the waves.
const fragment = `
uniform sampler2D lightMap;
uniform vec2 size;
uniform float viewport, time, depth, ready;
uniform vec3 disturbance;
${shafts}
${waterline}
varying vec2 coord;
void main() {
  vec2 p = vec2(coord.x, (1.-coord.y)*size.y/viewport);
  float phone = 1.-smoothstep(.7,1.2,size.x/viewport);
  float fall = depth*depth*(3.-2.*depth);
  // At entry, the visible slice of ocean begins immediately under the lip.
  // As the lip clears the lens, the entire ceiling is overhead.
  float below = max(0.,min(p.y,signedWaterline(p)));
  float y = below*(.84+fall*1.45)+fall*.22;
  float x = mix(.5,.68,phone)+(p.x-.5)*mix(.93,.49,phone)*(.91+.18*fall);
  vec2 flow = vec2(sin(y*31.+time*.41+2.*sin(x*9.)),cos(x*34.-time*.52+sin(y*14.)));
  vec2 lookup = vec2(x,1.-y)+flow*vec2(.0028,.0021)*(1.-smoothstep(.4,.95,y));
  vec3 light = texture2D(lightMap,lookup).rgb;
  vec3 haze = mix(vec3(.008,.056,.115),vec3(.003,.014,.038),smoothstep(.02,1.,p.y));
  // Looking up beneath the interface, transmitted skylight fills an oblique
  // window. Beyond its rippled rim the underside reflects the darker water.
  vec2 windowPos = vec2((p.x-mix(.67,.59,phone))*size.x/viewport,below+.16+.075*fall);
  windowPos /= mix(vec2(1.14,.68),vec2(.65,.31),fall);
  float radius = length(windowPos)+.028*flow.x+.015*flow.y;
  float windowLight = 1.-smoothstep(.84,1.08,radius);
  float path = fall*(1.18+1.25*below)+.24*below;
  vec3 transmission = exp(-path*vec3(2.55,1.36,.98));
  vec3 color = haze + light*transmission*ready*(.32+.68*windowLight)*(1.-smoothstep(.86,1.18,y));
  color += vec3(.025,.09,.093)*exp(-22.*abs(radius-.97))*(1.-.88*fall);
  float beam = shaftLight(vec2(p.x,below),time);
  color += vec3(.082,.23,.30)*beam;
  if (disturbance.z >= 0. && disturbance.z < 2.2) {
    vec2 offset = p*vec2(size.x,viewport)-disturbance.xy;
    float front = (length(offset)-disturbance.z*155.)/(28.+disturbance.z*13.);
    float scattered = exp(-front*front-1.55*disturbance.z)*smoothstep(0.,.13,disturbance.z);
    color += vec3(.041,.13,.16)*scattered*(.29+beam);
  }
  float cover = coverage(p);
  if (crossing < 1.) {
    float meniscus=signedWaterline(p);
    color+=vec3(.16,.25,.23)*exp(-abs(meniscus)*135.);
  }
  gl_FragColor = vec4(color*cover,cover);
}`

// The wing leading edge sweeps back toward the tips, with a scalloped trailing
// edge. Separate tapered strips form the whip tail and rolled cephalic fins.
function mantaGeometry() {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  function strip(rows: number, cols: number, point: (u: number, v: number) => number[]) {
    const first = positions.length / 3
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= cols; j++) {
        const u = i / rows, v = j / cols
        const [x, y, z, light] = point(u, v)
        positions.push(x, y, z)
        // Grazing light catches the anterior edge before reaching the broad wing.
        const rim = Math.exp(-v * 17) * Math.sin(Math.PI * u) ** .45
        colors.push(.019 + light*.115 + rim*.032, .083 + light*.19 + rim*.063, .14 + light*.21 + rim*.076)
        const k = first + i * (cols + 1) + j
        if (i < rows && j < cols) indices.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1)
      }
  }
  strip(68, 14, (u, v) => {
    const span = u * 2 - 1,
      s = Math.abs(span)
    const brow = 0.27 + 0.13 * Math.exp(-((s - 0.105) ** 2) / 0.003) - 0.49 * s ** 1.45
    const stern = -0.43 + 0.34 * Math.sin(Math.PI * s * 0.96) - 0.03 * s
    const x = brow + (stern - brow) * v * (1 - s ** 5)
    const keel = Math.exp((-s * s) / 0.032)
    return [
      x,
      span,
      0.1 * Math.sin(v * Math.PI) * (1 - s) + 0.12 * keel,
      0.12 + 0.38 * (1 - v) * (1 - s) + 0.26 * keel,
    ]
  })
  strip(20, 2, (u, v) => [
    -0.34 - u * 0.9,
    (v - 0.5) * 0.043 * (1 - u) + 0.048 * Math.sin(u * 3.2) * u,
    0.07 * (1 - u),
    0.18,
  ])
  for (const side of [-1, 1])
    strip(12, 4, (u, v) => [
      0.31 + u * 0.18,
      (0.095 + 0.053 * u + (v - 0.5) * 0.062 * (1 - u * 0.82)) * side,
      0.085 + 0.055 * Math.sin(v * Math.PI),
      0.29,
    ])
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  g.setIndex(indices)
  return g
}

export class Ocean {
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 4000)
  private interfaceUniforms = {
    crossing: { value: 1 },
    clock: { value: 0 },
    extent: { value: new Vector3() },
  }
  private water = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...this.interfaceUniforms,
        lightMap: { value: null },
        size: { value: new Vector2(1, 1) },
        viewport: { value: 1 },
        depth: { value: 1 },
        time: { value: 0 },
        ready: { value: 0 },
        disturbance: { value: new Vector3(0, 0, -10) },
      },
    }),
  )
  private ray = new Mesh(
    mantaGeometry(),
    new ShaderMaterial({
      vertexColors: true,
      side: DoubleSide,
      transparent: true,
      uniforms: {
        time: { value: 0 },
        visibility: { value: 1 },
        tint: { value: new Color() },
        extent: this.interfaceUniforms.extent,
      },
      vertexShader: `uniform float time; varying vec3 shade;
    void main(){ vec3 p=position; float s=abs(p.y);
      p.z+=s*s*.42*sin(time*1.35-2.1*s-position.x*1.8);
      p.y*=1.-.11*s*(1.+cos(time*1.35-1.4*s));
      p.y+=.055*sin(time*1.3+p.x*4.)*max(0.,-p.x-.4);
      shade=color*(1.+.18*sin(time*1.35-2.*s)*s); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec3 shade; uniform vec3 tint; uniform float visibility,time;
        uniform vec3 extent;
        ${shafts}
        void main(){
          float beam=shaftLight(vec2(gl_FragCoord.x/extent.x,(extent.y-gl_FragCoord.y)/extent.z),time);
          gl_FragColor=vec4(shade*tint + vec3(.036,.145,.16)*beam,visibility);
        }`,
    }),
  )
  private animal = new Group()
  // The koi that led the way down: seen from below against the light, it swims on
  // ahead a little way and fades into the dark.
  private guideMap = new CanvasTexture(paintKoi())
  private guideFish = new Mesh(
    new PlaneGeometry(1, 0.4, 28, 1),
    new ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: DoubleSide,
      uniforms: {
        ...this.interfaceUniforms,
        map: { value: null },
        phase: { value: 0 },
        beat: { value: 1 },
        alpha: { value: 0 },
        dark: { value: 0 },
        soft: { value: 0.002 },
        curl: { value: 0 },
      },
      vertexShader: `uniform float phase, beat, curl; varying vec2 vUv;
    void main(){ vUv=uv; vec3 p=position; float t=uv.x;
      p.y+=beat*.06*t*t*sin(phase-5.6*t)+curl*(t-.35)*(t-.35);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      // Seen from below against the bright surface: a soft backlit shape. Light glows
      // through the thin fins and catches the edges; the body keeps a hint of its colour.
      fragmentShader: `${waterline}
uniform sampler2D map; uniform float alpha, dark, soft; varying vec2 vUv;
    void main(){
      vec2 px = vec2(soft, soft * 2.5);
      vec4 c = texture2D(map, vUv) * .4;
      c += texture2D(map, vUv + vec2(px.x, 0.)) * .15 + texture2D(map, vUv - vec2(px.x, 0.)) * .15;
      c += texture2D(map, vUv + vec2(0., px.y)) * .15 + texture2D(map, vUv - vec2(0., px.y)) * .15;
      float a = c.a;
      float body = smoothstep(.55, .95, a);
      float edge = smoothstep(.06, .45, a) * (1. - body);
      vec3 shade = vec3(.012, .045, .075);
      vec3 glow = c.rgb / max(a, .001) * vec3(.32, .22, .2);
      vec3 col = mix(shade + glow * .35, vec3(.14, .36, .44), edge * .55);
      col = mix(col, vec3(.01, .05, .09), dark * .6);
      gl_FragColor = vec4(col, coverage(screenPoint()) * a * alpha * mix(.55, .92, body));
    }`,
    }),
  )
  private guideAt = Infinity
  private guideX = 0
  private snow = new Points(
    new BufferGeometry(),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { ...this.interfaceUniforms, dpr: { value: 1 } },
      vertexShader: `attribute float layer; attribute float sparkle; uniform float dpr; varying float a;
    void main(){a=(.09+.36*layer)*sparkle;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=(1.3+5.5*layer*layer)*dpr;}`,
      fragmentShader: `${waterline}
varying float a; void main(){vec2 p=gl_PointCoord-.5; float r=length(p*vec2(1.,.9));gl_FragColor=vec4(.65,.89,.98,coverage(screenPoint())*a*(1.-smoothstep(.08,.49,r)));}`,
    }),
  )
  private particles: { x: number; y: number; layer: number; phase: number; vx: number; vy: number }[] = []
  private w = 1
  private h = 1
  private view = 1
  // Direct arrivals see a ray already passing. A guided dive starts its own clock.
  private elapsed = 11
  private pulseAge = Infinity
  private disposed = false
  private texture = new TextureLoader().load('/ocean-light.webp', () => {
    if (this.disposed) return
    this.water.material.uniforms.ready.value = 1
    this.invalidate()
  })

  constructor(
    canvas: HTMLCanvasElement,
    private invalidate: () => void,
  ) {
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
    this.camera.position.z = 2000
    this.water.material.uniforms.lightMap.value = this.texture
    this.water.frustumCulled = false
    this.water.renderOrder = -10
    this.snow.frustumCulled = false
    this.animal.add(this.ray)
    this.guideMap.colorSpace = SRGBColorSpace
    this.guideFish.material.uniforms.map.value = this.guideMap
    this.guideFish.visible = false
    this.guideFish.frustumCulled = false
    const photo = new Image()
    photo.onload = () => {
      if (this.disposed) return
      this.guideMap.image = paintKoi(photo)
      this.guideMap.needsUpdate = true
    }
    photo.src = '/koi-top.webp'
    this.scene.add(this.water, this.animal, this.guideFish, this.snow)
  }
  resize(width: number, height: number) {
    this.w = width
    this.h = height
    this.view = Math.min(innerHeight, height)
    const dpr = Math.min(devicePixelRatio, 1.25)
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(width, height, false)
    Object.assign(this.camera, { left: 0, right: width, top: height, bottom: 0 })
    this.camera.updateProjectionMatrix()
    this.water.material.uniforms.size.value.set(width, height)
    this.water.material.uniforms.viewport.value = this.view
    this.interfaceUniforms.extent.value.set(width * dpr, height * dpr, this.view * dpr)
    this.snow.material.uniforms.dpr.value = dpr
    const count = Math.min(330, Math.ceil((width * height) / 5900))
    this.particles = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      layer: 0.13 + 0.82 * Math.random() ** 1.6,
      phase: Math.random() * 6.28,
      vx: 0,
      vy: 0,
    }))
    const g = this.snow.geometry
    g.dispose()
    g.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3))
    g.setAttribute(
      'layer',
      new BufferAttribute(
        Float32Array.from(this.particles, (p) => p.layer),
        1,
      ),
    )
    g.setAttribute(
      'sparkle',
      new BufferAttribute(
        Float32Array.from(this.particles, () => 0.48 + Math.random() * 0.52),
        1,
      ),
    )
  }
  /** The koi went under at page x; it shows up below at the given time. */
  guide(x: number, at: number) {
    this.elapsed = -5
    this.guideX = x
    this.guideAt = at
  }
  stir(x: number, y: number) {
    this.water.material.uniforms.disturbance.value.set(x, y, 0)
    this.pulseAge = 0
  }
  draw(time: number, dt: number, speed: number, depth: number, still: boolean, crossing: number) {
    this.elapsed += still ? 0 : dt
    const t = still ? 0 : time
    this.interfaceUniforms.crossing.value = still ? 1 : crossing
    this.interfaceUniforms.clock.value = t
    this.water.material.uniforms.time.value = t
    this.water.material.uniforms.depth.value = depth
    this.ray.material.uniforms.time.value = t
    this.ray.material.uniforms.tint.value.setRGB(1 - 0.44 * depth, 1 - 0.31 * depth, 1 - 0.26 * depth)
    const phone = this.w < 760
    const passage = (still ? 11 : Math.max(0, this.elapsed) % 42) / 21
    const x = 1.23 - passage * 1.1
    const y = (phone ? 0.135 : 0.19) + 0.09 * Math.sin(passage * Math.PI) - 0.13 * passage
    const retreat = Math.max(0, passage - 0.48)
    this.animal.visible = (still || this.elapsed >= 0) && passage < 1 && depth > 0.8
    this.ray.material.uniforms.visibility.value = Math.max(0, 1 - retreat * 2.05)
    this.animal.position.set(this.w * x, this.h - this.view * y, 8)
    this.animal.rotation.set(
      0.67 + 0.19 * Math.sin(t * 0.31),
      0.18 + 0.3 * passage,
      Math.PI - 0.15 + 0.38 * passage,
    )
    this.animal.scale.setScalar(Math.min(this.w * (phone ? 0.25 : 0.16), 215) * (1.03 - 0.87 * retreat))
    const pulse = this.water.material.uniforms.disturbance.value
    this.pulseAge += dt
    pulse.z = still || this.pulseAge > 2.2 ? -10 : this.pulseAge
    this.swimGuide(t, still)
    const pos = this.snow.geometry.getAttribute('position')
    const damp = Math.exp(-dt * 2.4)
    this.particles.forEach((p, i) => {
      if (!still) {
        if (pulse.z >= 0) {
          const dx = p.x - pulse.x,
            dy = p.y - pulse.y,
            distance = Math.hypot(dx, dy)
          const front = (distance - pulse.z * 155) / 30
          const push =
            (360 * p.layer * Math.exp(-front * front - 1.55 * pulse.z) * dt) / Math.max(1, distance)
          p.vx += dx * push
          p.vy += dy * push
        }
        const current =
          5 +
          13 * Math.sin(t * 0.19 + (p.y / this.view) * 3.7 + p.layer * 2.1) +
          5 * Math.sin(t * 0.32 + p.phase)
        p.x += (p.vx + current * p.layer - speed * 0.065 * p.layer) * dt
        p.y += (p.vy + 3 + 6 * p.layer - speed * (0.12 + 1.35 * p.layer * p.layer)) * dt
        p.vx *= damp
        p.vy *= damp
        p.x = (p.x + this.w) % this.w
        p.y = (p.y + this.h) % this.h
      }
      pos.setXYZ(i, p.x, this.h - p.y, 12)
    })
    pos.needsUpdate = true
    this.renderer.render(this.scene, this.camera)
  }
  private swimGuide(t: number, still: boolean) {
    const u = (t - this.guideAt) / 4.6
    this.guideFish.visible = !still && u >= 0 && u < 1
    if (!this.guideFish.visible) {
      if (u >= 1) this.guideAt = Infinity
      return
    }
    const phone = this.w < 760
    const length = Math.min(phone ? this.w * 0.42 : this.w * 0.17, 270)
    // Down and away, toward the side with more room, on a gentle curve.
    const side = this.guideX < this.w * 0.5 ? 1 : -1
    const travel = u * (2 - u)
    const heading = side > 0 ? -0.5 - 0.35 * u : Math.PI + 0.5 + 0.35 * u
    const x = this.guideX + side * this.w * (phone ? 0.32 : 0.26) * travel
    const y = this.h - this.view * (0.2 + 0.2 * travel * travel)
    const m = this.guideFish.material.uniforms
    m.phase.value = t * 6.2
    // The body bends along the curve it is swimming.
    m.curl.value = side * 0.09
    m.beat.value = 1 - 0.55 * u
    m.alpha.value = Math.min(1, u * 5) * (1 - Math.max(0, (u - 0.45) / 0.55)) ** 1.4 * 0.92
    m.dark.value = u
    m.soft.value = 0.0015 + 0.006 * travel
    this.guideFish.position.set(x, y, 10)
    // The photo's head is at the left of the strip.
    this.guideFish.rotation.set(0, 0, heading + Math.PI)
    this.guideFish.scale.set(length * (1 - 0.38 * travel), length * (1 - 0.38 * travel), 1)
  }
  dispose() {
    this.disposed = true
    this.guideMap.dispose()
    for (const m of [this.water, this.ray, this.guideFish, this.snow]) {
      m.geometry.dispose()
      m.material.dispose()
    }
    this.texture.dispose()
    this.renderer.dispose()
  }
}
