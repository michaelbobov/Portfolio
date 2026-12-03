import { MAX_RINGS, SQUASH, RING_LIFETIME, RING_SPEED } from './waves'

export const screenTriangle = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(p.x, 1. - p.y);
  gl_Position = vec4(2. * p - 1., 0., 1.);
}`

// The koi, a photograph skinned along its spine, drawn in page pixels through the
// same camera as the water. The shadow pass reuses the strip, shifted and dark.
export const fishMesh = `#version 300 es
in vec4 vertex;
uniform vec2 view, anchor, offset;
uniform vec3 cam;
out vec2 at;
void main() {
  vec2 s = anchor + (vertex.xy + offset - anchor - cam.xy) * cam.z;
  at = vertex.zw;
  gl_Position = vec4(s.x / view.x * 2. - 1., 1. - s.y / view.y * 2., 0., 1.);
}`

export const fishSkin = `#version 300 es
precision highp float;
in vec2 at;
out vec4 color;
uniform sampler2D tex;
uniform float alpha, tint;
void main() {
  vec4 k = texture(tex, at);
  // Written in linear light for the water to composite.
  color = vec4(pow(k.rgb, vec3(2.2)) * tint, k.a * alpha);
}`

// The page is a shallow sheet of clear water over white. Still water is exactly the
// page colour; only what the water changes shows: rings, the koi under it, its
// shadow, the reflections of the words and cards, and (opt-in) the visitor.
export const water = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D mirrors, selfie, fishLayer;
uniform vec2 view, anchor;
uniform float scale, time, fishOn;
// The camera looks at anchor + cam.xy from cam.z times closer; (0,0,1) is the page at rest.
uniform vec3 cam;
// The visitor's own camera, mirrored in the water: x = on (0..1), y = width / height.
uniform vec2 selfieOn;
uniform vec4 rings[${MAX_RINGS}], rects[4], poses[4];
// The floating cards as they are now (x, y, width, height), in page pixels.
uniform vec4 cards[3];
uniform int ringCount;
const float squash = ${SQUASH};
// The page tone, a cool white that settles a shade deeper toward the bottom (linear).
const vec3 paperTop = vec3(.939,.947,.973), paperBottom = vec3(.903,.909,.940);
vec3 paper;

// A soft white studio, reflected in the surface where it tilts.
vec3 studio(vec3 r) {
  float wall = smoothstep(-.22,.53,r.y);
  vec3 env = mix(vec3(.54,.57,.60), vec3(.94,.95,.97), wall);
  env += .28 * exp(-pow(abs(r.y+.30 + .12*r.x)*5.,2.));
  float panel = abs(dot(r,normalize(vec3(.34,.88,-.22))) - .34);
  float silk = 1. - smoothstep(.05,.27,panel);
  return env + vec3(.49,.50,.54) * silk + vec3(.16) * smoothstep(-.42,.88,-r.x);
}
float fresnel(vec3 n, vec3 eye) {
  return .0204 + .9796 * pow(1. - clamp(dot(n,eye),0.,1.), 5.);
}
vec2 turn(vec2 v, float angle) {
  float c=cos(angle), s=sin(angle);
  return vec2(c*v.x-s*v.y,s*v.x+c*v.y);
}
// Two slow trains of rings that never stop, so the water always reads as water:
// one spreading from beside the name, one from among the work.
void swell(vec2 px, inout vec2 slope, inout float curvature) {
  for (int i=0; i<2; ++i) {
    vec2 source = i==0 ? vec2(.31,.34)*view : vec2(.70,.86)*view;
    vec2 delta = (px-source)/vec2(1.,squash);
    float d = length(delta);
    const float k = .066;
    float ph = d*k - time*1.75 - float(i)*2.1;
    float a = (i==0 ? .9 : .62) * smoothstep(20.,240.,d) * exp(-d/(1300.*scale));
    slope += delta/max(d,.1) * a*k*cos(ph);
    // Long, low swells show mostly as light gathered on the floor under each crest.
    curvature -= 2.6*a*k*k*sin(ph);
  }
}

// How far a wave from \`from\` has to travel past a card to reach \`at\`, in water
// coordinates; negative when the card is not in the way.
float behind(vec2 from, vec2 at, vec4 card, float grow) {
  vec2 lo = vec2(card.x - grow, card.y - grow) / vec2(1., squash);
  vec2 hi = vec2(card.x + card.z + grow, card.y + card.w + grow) / vec2(1., squash);
  vec2 a = from / vec2(1., squash), d = at / vec2(1., squash) - a;
  vec2 inv = 1. / (abs(d) + 1e-4) * sign(d + 1e-6);
  vec2 t0 = (lo - a) * inv, t1 = (hi - a) * inv;
  vec2 near = min(t0, t1), far = max(t0, t1);
  float enter = max(near.x, near.y), leave = min(far.x, far.y);
  if (leave < max(enter, 0.) || enter > 1. || enter < 0.) return -1.;
  return max(0., 1. - leave) * length(d);
}

// The cards stand in the water: a wave can't pass through one. Straight behind a
// card the water stays calm, and further on the wave bends back in around its ends.
float sheltered(vec2 from, vec2 at) {
  float open = 1.;
  for (int c=0; c<3; ++c) {
    vec4 card = cards[c];
    if (card.z < 1.) continue;
    float shade = 0.;
    for (int k=0; k<3; ++k) {
      float past = behind(from, at, card, float(k-1) * 14.);
      if (past >= 0.) shade += exp(-past / (card.z * .55));
    }
    open *= 1. - shade / 3.;
  }
  return open;
}

void main() {
  paper = mix(paperTop, paperBottom, smoothstep(.0,1.,uv.y));
  vec2 px = anchor + cam.xy + (uv * view - anchor) / cam.z;
  vec2 slope = vec2(0.);
  float curvature = 0.;
  swell(px, slope, curvature);
  for (int i=0; i<${MAX_RINGS}; ++i) {
    if(i>=ringCount) break;
    vec4 ring = rings[i];
    float age=time-ring.z;
    vec2 delta=(px-ring.xy)/vec2(1.,squash);
    float d=length(delta);
    float front=d-age*${RING_SPEED.toFixed(1)}, width=18.+16.*age;
    if (age<0. || age>${RING_LIFETIME.toFixed(1)} || abs(front)>4.*width) continue;
    // Radial derivative of waves.ts waveHeight, including envelope spreading.
    float a=8.5*ring.w*exp(-.5*front*front/(width*width)-.43*age)*inversesqrt(1.+d/160.);
    // Only waves strong enough to matter are worth testing against the cards.
    if (ring.w > .3) a *= sheltered(ring.xy, px);
    float ph=front*.078;
    slope += delta/max(d,.1)*a*(-.078*sin(ph)-cos(ph)*(front/(width*width)+.5/(160.+d)));
    curvature -= a*.078*.078*cos(ph);
  }
  const vec3 up = vec3(0.,1.,0.);
  vec3 n = normalize(vec3(-slope.x,1.,-slope.y));
  vec3 eye = normalize(vec3((.5-uv.x)*.12,squash,.94));
  float f = fresnel(n,eye), still = fresnel(up,eye);
  vec3 incoming = refract(-eye,n,1./1.333);
  vec3 flatRay = refract(-eye,up,1./1.333);
  vec2 through = (incoming.xz/min(incoming.y,-.05) - flatRay.xz/flatRay.y) * vec2(1.,squash);

  // The white floor, a touch brighter where a crest focuses light and dimmer behind it.
  vec3 bed = paper * (1. - clamp(curvature*1.3,-.11,.11));
  if(fishOn > 0.) {
    // The koi layer, seen through the surface: bent a little by the slope above it.
    vec4 k = texture(fishLayer, vec2(uv.x, 1.-uv.y) + vec2(through.x, -through.y) * 5. / view);
    // Only a thin film of water lies over it, so it stays nearly true to colour.
    bed = bed * (1. - k.a) + mix(k.rgb, paper * k.a, .04);
  }
  vec3 lit = mix(bed, studio(reflect(-eye,n)), f);
  vec3 calm = mix(paper, studio(reflect(-eye,up)), still);
  lit = paper + (lit - calm);
  vec3 srgb = pow(clamp(lit,0.,1.),vec3(1./2.2));

  if(selfieOn.x > 0.) {
    // The visitor, reflected in pale water: mirrored like a mirror, large and soft,
    // with no frame. Where they are dark the water darkens; where they are light it
    // barely changes, so it reads as a reflection on the surface and never as a
    // video on top of the page. It spreads out from the middle as it comes on.
    float tall = clamp(view.y*.95,340.,980.);
    vec2 q = (px - anchor - vec2(0.,tall*.08)) / vec2(tall*selfieOn.y, tall);
    float reach = length(q*vec2(selfieOn.y,1.));
    float spread = smoothstep(selfieOn.x*.95, selfieOn.x*.95 - .3, reach);
    float edge = 1. - smoothstep(.18, .62, length(q*vec2(1.,1.08)));
    vec2 at = vec2(.5 - q.x, .5 + q.y) + slope*.11*vec2(1.,1.4);
    // Five soft taps: a little out of focus, as a reflection on moving water is.
    vec2 tap = vec2(4./640., 4./480.);
    vec3 face = texture(selfie, at).rgb*.36
      + (texture(selfie, at+vec2(tap.x,0.)).rgb + texture(selfie, at-vec2(tap.x,0.)).rgb
       + texture(selfie, at+vec2(0.,tap.y)).rgb + texture(selfie, at-vec2(0.,tap.y)).rgb)*.16;
    float lum = dot(face, vec3(.299,.587,.114));
    vec3 tone = mix(vec3(lum), face, .4) * vec3(.95,.98,1.03);
    vec3 mirrored = srgb * (.52 + .5*tone);
    srgb = mix(srgb, mirrored, selfieOn.x * spread * edge * (.48 + .3*f));
  }
  for(int i=0;i<4;++i) {
    vec4 rect=rects[i], pose=poses[i];
    if(rect.z < 1. || pose.w < .001) continue;
    vec2 hinge=rect.xy+vec2(.5*rect.z,0.);
    vec2 displaced=px + slope*24.*vec2(1.,squash*1.7);
    vec2 p=turn(displaced-hinge-pose.xy,-pose.z)+vec2(.5*rect.z,0.);
    vec2 local=p/rect.zw;
    if(any(lessThanEqual(local,vec2(0))) || any(greaterThanEqual(local,vec2(1)))) continue;
    // Stay half a texel inside this slot so the next one never bleeds in.
    vec4 mirror=texture(mirrors,vec2(local.x,(float(i)+clamp(local.y,.006,.994))*.25));
    srgb=mix(srgb,mirror.rgb,mirror.a*pose.w);
  }
  color=vec4(srgb,1.);
}`
