// One displaced surface. The depth buffer from the pond-bed pass includes the
// glass and its printed face, so a crest can cross the glass at any point.
const outlines = /* glsl */ `
uniform vec4 cards[3];
uniform vec2 yaws[3];
float rim(vec2 q, vec2 size) {
  float radius = min(25., size.x * .14);
  vec2 d = abs(q) - size + radius;
  return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - radius;
}
vec2 localPoint(vec2 p, int i) {
  vec2 cs = yaws[i];
  return mat2(cs.x, cs.y, -cs.y, cs.x) * (p - cards[i].xy);
}`

export const waterVertex = /* glsl */ `
${outlines}
uniform sampler2D heights;
uniform vec4 pulses[8], wake;
uniform vec4 sweepA, sweepB;
uniform int pulseCount;
uniform float waveSpeed, swellTime;
varying float vLeading;
uniform vec3 topPlanes[3];
uniform vec2 grid;
varying vec3 vWorld;
varying vec2 vSlope;
varying float vEyeDepth;
void main() {
  // PlaneGeometry's first row is at negative world Z.
  vec2 st = (vec2(uv.x, 1. - uv.y) * (grid - 1.) + .5) / grid;
  vec3 field = texture2D(heights, st).rgb;
  vec4 world = modelMatrix * vec4(position, 1.);
  float level = (field.r * 255. - 128.) * .20;
  vSlope = (field.gb * 255. - 128.) / 127.;
  vLeading = 0.;
  if (swellTime >= 0.) {
    vec2 phase = vec2(dot(world.xz, vec2(.005, .004)) + swellTime * 1.03,
                      dot(world.xz, vec2(-.003, .007)) - swellTime * 1.23);
    level += dot(sin(phase), vec2(1.05, .64));
    vSlope += 1.05 * cos(phase.x) * vec2(.005, .004) + .64 * cos(phase.y) * vec2(-.003, .007);
  }
  float inside = 0.;
  float face = 0.;
  for (int i = 0; i < 3; i++) {
    if (cards[i].z <= 0.) continue;
    vec2 p = localPoint(world.xz, i);
    float shore = rim(p, cards[i].zw);
    if (shore < 0.) {
      inside = -shore;
      face = topPlanes[i].x + dot(topPlanes[i].yz, p);
    }
  }
  // The shallow shelf floods from the perimeter. Ahead of the arriving
  // crest the sheet tapers to zero thickness over the tilted, moving glass.
  float shelf = smoothstep(0., 31., inside);
  level = mix(level, min(level, face - 3.4), shelf);
  for (int i = 0; i < 8; i++) {
    if (i >= pulseCount) break;
    vec4 pulse = pulses[i];
    vec2 ray = world.xz - pulse.xy;
    float radius = length(ray);
    // Travel slows over glass. Both delay and amplitude are continuous at the rim.
    float front = radius + 22. * (1. - exp(-inside / 76.)) - pulse.z * waveSpeed;
    float width = (front > 0. ? 23. : 50.) + min(radius * .012, 13.);
    float f = front / width;
    if (abs(f) < 3.5) {
      float crest = exp(-.5 * f * f) * 18. * pulse.w / sqrt(1. + radius / 380.);
      crest *= smoothstep(0., .075, pulse.z) * (1. - smoothstep(3.1, 4., pulse.z)) * mix(1., .83, shelf);
      level += crest;
      vLeading = max(vLeading, smoothstep(-.32, .8, f) * smoothstep(.12, 2.3, crest));
      vSlope += (-f / width * crest) * ray / max(radius, 1.);
    }
  }
  // The opening's single straight wave: a broad, gentle crest with a shallow
  // trough behind it. It runs onto the glass a little slower, as the rings do.
  // With sweepB.w set, the same wave is a ring spreading from one point.
  if (sweepB.z > 0.) {
    vec2 rel = world.xz - sweepA.xy;
    float spread = length(rel);
    bool radial = sweepB.w > .5;
    vec2 dir = radial ? rel / max(spread, 1.) : sweepA.zw;
    float along = radial ? spread : dot(rel, sweepA.zw);
    float front = along + 22. * (1. - exp(-inside / 76.)) - sweepB.x * sweepB.y;
    float width = front > 0. ? 52. : 88.;
    float f = front / width;
    if (f > -6. && f < 3.5) {
      float g = (front + 190.) / 70.;
      float gain = 18. * sweepB.z * mix(1., .83, shelf) * (radial ? 1. / sqrt(1. + spread / 900.) : 1.);
      float crest = (exp(-.5 * f * f) - .32 * exp(-.5 * g * g)) * gain;
      level += crest;
      vLeading = max(vLeading, smoothstep(-.32, .8, f) * smoothstep(.12, 2.3, crest));
      vSlope += (-f / width * exp(-.5 * f * f) + .32 * g / 70. * exp(-.5 * g * g)) * gain * dir;
    }
  }
  // A short, directional tail wake dies with the power stroke.
  if (wake.w > .01) {
    vec2 heading = vec2(cos(wake.z), sin(wake.z));
    vec2 delta = world.xz - wake.xy;
    float aft = -dot(delta, heading);
    float side = dot(delta, vec2(-heading.y, heading.x));
    float fork = (abs(side) - .27 * aft) / 7.;
    float trail = smoothstep(-3., 11., aft) * (1. - smoothstep(13., 64., aft)) * exp(-fork * fork) * wake.w;
    level += trail * .84;
    vSlope += vec2(-heading.y, heading.x) * (-.24 * fork * sign(side) * trail);
  }
  world.y += level;
  vWorld = world.xyz;
  vec4 eye = viewMatrix * world;
  vEyeDepth = -eye.z;
  gl_Position = projectionMatrix * eye;
}`

export const waterFragment = /* glsl */ `
${outlines}
uniform sampler2D under, title, selfie;
uniform vec3 dimples[3];
uniform highp sampler2D bedDepth;
uniform vec2 resolution;
uniform vec4 page, titleRect;
uniform vec3 selfieOn;
uniform vec2 anchor;
uniform float titleAlpha, deep;
uniform vec2 clipRange;
varying vec3 vWorld;
varying vec2 vSlope;
varying float vEyeDepth, vLeading;
uniform vec3 topPlanes[3];

void main() {
  vec2 uv = gl_FragCoord.xy / resolution;
  float z = texture2D(bedDepth, uv).r;
  float depth = clipRange.x * clipRange.y / (clipRange.y - z * (clipRange.y - clipRange.x)) - vEyeDepth;
  vec3 dry = texture2D(under, uv).rgb;
  float wet = smoothstep(-.5, .65, depth);
  if (wet == 0.) {
    gl_FragColor = vec4(dry, 1.);
    #include <colorspace_fragment>
    return;
  }
  float nearest = 1.e5;
  float freeboard = 0.;
  for (int i = 0; i < 3; i++) {
    if (cards[i].z <= 0.) continue;
    vec2 p = localPoint(vWorld.xz, i);
    float d = rim(p, cards[i].zw);
    if (d < nearest) {
      nearest = d;
      freeboard = topPlanes[i].x + dot(topPlanes[i].yz, p) - vWorld.y;
    }
  }

  vec2 slope = vSlope;
  for (int i=0;i<3;i++) {
    vec3 hit=dimples[i];
    if (hit.z<0. || hit.z>.94) continue;
    vec2 radial=vWorld.xz-hit.xy;
    float r=length(radial), front=r-4.-hit.z*36.;
    float crest=exp(-front*front*.19)-.58*exp(-(front+3.)*(front+3.)*.32);
    slope+=radial/max(r,1.)*crest*.37*(1.-smoothstep(.2,.94,hit.z));
  }
  float onGlass = 1. - smoothstep(-10., 0., nearest);
  float film = onGlass * smoothstep(0., 3., depth);
  // Refraction grows with the water column. Frost diffuses only submerged glass.
  vec2 bend = vec2(-slope.x, slope.y) * min(max(depth, 0.) * .42 + 1.8, 28.) + vec2(-slope.x, slope.y) * 13. * onGlass;
  vec2 through = uv + bend / (page.zw * resolution);
  vec3 below = texture2D(under, through).rgb;
  float frosted = (1. - smoothstep(3., 21., abs(nearest))) * smoothstep(0., 9., depth);
  if (frosted > .005) {
    vec2 b = (1. + 1.5 * frosted) / resolution;
    below = mix(below, .25 * (texture2D(under, through + b).rgb + texture2D(under, through - b).rgb
      + texture2D(under, through + vec2(b.x, -b.y)).rgb + texture2D(under, through + vec2(-b.x, b.y)).rgb), frosted * .7);
  }

  float tilt = dot(slope, vec2(-.48, .88));
  float lip = nearest - 1.8 - clamp(vWorld.y * .98, -7., 8.);
  float contact = exp(-abs(lip - 5.) * .24);
  float highlight = exp(-lip * lip * .18);
  float rimLight = (.55 + .45 * smoothstep(-.12, .2, tilt)) * smoothstep(-12., -.5, freeboard);
  // Narrow light on the advancing edge of the film; the depth crossing also
  // moves across the artwork itself, wherever the crest clears the top.
  float edgeWidth = clamp(fwidth(depth) * 3.2, .75, 1.9);
  float filmEdge = (1. - smoothstep(0., edgeWidth, abs(depth - 1.2))) * smoothstep(.016, .12, length(slope));
  float proximity = exp(-abs(nearest) / 34.);
  float ring = clamp(tilt * .47, -.075, .094) + proximity * clamp(tilt * .27, -.053, .07);
  // A narrow reflected window catches only the steep shoulder of each crest.
  float glint = smoothstep(.08, .34, tilt) * (.042 + .055 * proximity);
  float filmShadow = exp(-abs(depth - 1.7) * 1.3) * smoothstep(.04, .24, length(slope));
  vec3 color = below * (1. - contact * .058 - .04 * filmShadow + ring + glint) + highlight * rimLight * .092;
  // Skylight in a shallow sheet; the narrow specular lip runs across the print.
  // Deep down at night the sky it mirrors is a dim blue, so the crests carry the light.
  vec3 sky = mix(vec3(.72, .80, .85), vec3(.24, .34, .5), deep);
  color = mix(color, sky, film * (.055 + .115 * smoothstep(.04, .31, length(slope))));
  color += film * smoothstep(.13, .34, tilt) * .035;
  color = mix(color, vec3(1.), .006 * (1. - deep) + filmEdge * (.14 + onGlass * (.14 + .35 * vLeading)) * (1. - .6 * deep));
  color += filmEdge * .013;
  // Anything floating sits IN the water: just below the surface it is tinted and a
  // little darker, and a thin meniscus line marks where the surface meets it.
  float shallow = smoothstep(.4, 4., depth) * (1. - smoothstep(10., 17., depth)) * (1. - onGlass);
  color *= mix(vec3(1.), vec3(.8, .87, .91), shallow);
  float waterline = exp(-abs(depth - .7) * 1.7) * (1. - onGlass);
  color *= 1. - .16 * waterline * step(-.5, depth) * (1. - step(17., depth));
  // The crest of a passing wave catches the light in open water too.
  color += vLeading * (1. - onGlass) * .073 * (1. - deep);
  // In the deep, the surface itself is what you see: a faint sheen that brightens
  // toward the top of the view, and every slope catching it.
  // (Linear light: these small numbers are a clearly visible glow once encoded.)
  float sheen = (.003 + .009 * uv.y) + .35 * glint + .07 * clamp(tilt, 0., .4);
  color += deep * sheen * vec3(.42, .6, .9) * wet;
  color = mix(dry, color, wet);

  vec2 at = page.xy + vec2(gl_FragCoord.x, resolution.y - gl_FragCoord.y) * page.zw;
  float down = at.y - titleRect.y;
  vec2 q = vec2(at.x - slope.x * 16., titleRect.y - down * 1.08 + slope.y * 15.);
  vec2 tuv = (q - titleRect.xy + vec2(0., titleRect.w)) / max(titleRect.zw, vec2(1.));
  if (down > 0. && all(greaterThan(tuv, vec2(0.))) && all(lessThan(tuv, vec2(1.)))) {
    float fade = .23 * titleAlpha * (1. - smoothstep(0., titleRect.w * .66, down));
    color *= 1. - texture2D(title, tuv).a * fade * wet;
  }
  if (selfieOn.x > 0.) {
    float tall = clamp(resolution.y * page.w * .95, 340., 980.);
    vec2 faceUV = (at - anchor - vec2(0., tall * .08)) / vec2(tall * selfieOn.y, tall);
    float spread = 1. - smoothstep(selfieOn.x * .95 - .3, selfieOn.x * .95, length(faceUV * vec2(selfieOn.y, 1.)));
    float edge = 1. - smoothstep(.18, .62, length(faceUV * vec2(1., 1.08)));
    vec3 face = texture2D(selfie, vec2(.5 - faceUV.x, .5 + faceUV.y) - slope * .06).rgb;
    color = mix(color, color * (.52 + .5 * mix(vec3(dot(face, vec3(.299, .587, .114))), face, .4)), selfieOn.x * spread * edge * .55 * wet);
  }
  gl_FragColor = vec4(color, 1.);
  #include <colorspace_fragment>
}`

export const floorVertex = /* glsl */ `
varying vec2 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.);
  vWorld = world.xz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`

// Cache the slowly evolving light field on the pond bed. Card shadows and
// reflections still resolve at the full artwork resolution in the floor pass.
export const causticVertex = `
uniform vec4 lightBounds;
varying vec2 vWorld;
void main() {
  vWorld=mix(lightBounds.xy,lightBounds.zw,uv);
  gl_Position=vec4(position.xy,0.,1.);
}`
export const causticFragment = `
uniform float time;
varying vec2 vWorld;
vec2 hash2(vec2 c) {
  c = vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)));
  return fract(sin(c) * 43758.5453);
}
// Sunlight focused by a moving surface: bright, thin lines where cells meet.
// Each cell's centre wanders on its own small orbit, so the net slowly breathes.
float net(vec2 q, float t) {
  vec2 cell = floor(q), f = fract(q);
  float d1 = 8., d2 = 8.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y));
    vec2 h = hash2(cell + o);
    vec2 r = o + .5 + .38 * sin(t * (.55 + .5 * h) + 6.2831 * h) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  float edge = sqrt(d2) - sqrt(d1);
  return exp(-edge * edge * 150.);
}
float caustics(vec2 p, float t) {
  // The net is warped by a long, slow swell, so no line is ever straight.
  vec2 w = p + 30. * vec2(sin(p.y * .011 + t * .23), cos(p.x * .0093 - t * .19))
    + 13. * vec2(sin(p.y * .029 - p.x * .011 + t * .41), cos(p.x * .027 + p.y * .013 - t * .37));
  float a = net(w / 124., t * .62);
  float b = net((w + vec2(311., 173.)) / 76., t * .81 + 4.);
  // Where two nets cross, the light gathers into bright knots.
  return clamp(a * .7 + b * .35 + a * b * 1.6, 0., 1.6);
}

void main() { gl_FragColor=vec4(vec3(caustics(vWorld,time)*.625),1.); }
`

export const floorFragment = /* glsl */ `
${outlines}
uniform vec3 tint;
uniform sampler2D face0, face1, face2;
uniform float deep;
uniform vec4 lightBounds;
uniform sampler2D lightField;
varying vec2 vWorld;


void main() {
  vec2 p = vWorld;
  float shade = 0.;
  vec3 reflection = vec3(0.);
  for (int i = 0; i < 3; i++) {
    if (cards[i].z <= 0.) continue;
    // Parallax of the bed below the glass, with a wide penumbra.
    vec2 local = localPoint(p - vec2(4., -10.), i);
    float front = local.y - cards[i].w;
    if (front > 0. && front < 48. && abs(local.x) < cards[i].z) {
      vec2 uv = vec2(.5 + local.x / (2. * cards[i].z), front / 70.);
      vec3 image = i == 0 ? texture2D(face0, uv, 3.).rgb : i == 1 ? texture2D(face1, uv, 3.).rgb : texture2D(face2, uv, 3.).rgb;
      float fade = (1. - smoothstep(0., 48., front)) * smoothstep(0., 18., cards[i].z - abs(local.x));
      reflection += (vec3(1.) - image) * fade * .10;
    }
    // Each card's shadow falls down and to the right of it, soft at the edge.
    vec2 below = localPoint(p - vec2(16., 22.), i);
    shade = max(shade, 1. - smoothstep(-30., 46., rim(below, cards[i].zw)));
  }
  // The bed: a cool pale floor that deepens slightly in broad, soft patches.
  float depth = .5 + .25 * sin(p.x * .0042 + 1.3) * sin(p.y * .0051 - .7) + .25 * sin((p.x + p.y) * .0027);
  vec3 bed = tint - vec3(.046, .036, .026) - vec3(.02, .016, .009) * depth;
  float light = texture2D(lightField,(p-lightBounds.xy)/(lightBounds.zw-lightBounds.xy)).r * 1.6 * (1. - .85 * shade);
  vec3 color = bed * (1. - .16 * shade) + vec3(.085, .083, .078) * light - reflection;
  // Beneath the surface: midnight blue, the light a faint net far above.
  vec3 abyss = vec3(.0022, .0055, .016) + vec3(.0018, .0035, .009) * depth;
  color = mix(color, abyss * (1. - .35 * shade) + vec3(.006, .013, .03) * light, deep);
  gl_FragColor = vec4(color, 1.);
  #include <colorspace_fragment>
}`

// Frost scatters light through the bevel. Printed artwork is composited onto
// the upper surface only; the side walls remain translucent-looking glass.
export const glassVertex = /* glsl */ `
varying vec3 local, surfaceNormal;
varying vec2 placed;
void main() {
  local = position;
  surfaceNormal = normal;
  placed = (modelMatrix * vec4(position, 1.)).xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`
export const glassFragment = /* glsl */ `
uniform sampler2D artwork;
uniform vec2 size;
uniform float thickness, alpha, revealAt;
uniform vec4 reveal;
varying vec3 local, surfaceNormal;
varying vec2 placed;
void main() {
  // Behind the passing crest the card is there; ahead of it, not yet.
  float along = dot(reveal.zw, reveal.zw) > .5 ? dot(placed - reveal.xy, reveal.zw) : length(placed - reveal.xy);
  float uncovered = 1. - smoothstep(revealAt - 150., revealAt + 30., along);
  vec2 uv = vec2(local.x, -local.z) / size + .5;
  float h = clamp(local.y / thickness, 0., 1.);
  vec3 n = normalize(surfaceNormal);
  float light = dot(n, normalize(vec3(-.42, .65, .53)));
  vec3 glass = mix(vec3(.55, .575, .595), vec3(.922, .927, .935), h);
  glass += .065 * light + .045 * pow(max(light, 0.), 6.);
  vec4 ink = texture2D(artwork, uv);
  float top = smoothstep(thickness - 3.4, thickness - .1, local.y);
  gl_FragColor = vec4(mix(glass, ink.rgb, ink.a * top), alpha * uncovered);
  #include <colorspace_fragment>
}`
