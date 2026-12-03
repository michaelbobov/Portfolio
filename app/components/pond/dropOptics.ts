import {
  CubeUVReflectionMapping, LinearFilter, MeshPhysicalMaterial, ShaderChunk, TextureLoader,
  type Texture, type Vector3,
} from 'three'
import studioAtlas from './dropStudio.png'

// Pre-filtered from Sergej Majboroda's CC0 Studio Small 09, Poly Haven.
// A monochrome, log-encoded PMREM preserves the octabox highlights in 8 bits
// and saves baking the studio into a cube during the opening.
export async function loadStudio() {
  const texture = await new TextureLoader().loadAsync(studioAtlas.src)
  texture.mapping = CubeUVReflectionMapping
  texture.flipY = false
  texture.generateMipmaps = false
  texture.minFilter = LinearFilter
  return texture
}

export function liquid(pond: Texture, pondCenter: Vector3, kind: 'drop' | 'sheet' | 'reflection' = 'drop') {
  const material = new MeshPhysicalMaterial({
    color: 0xffffff, transmission: 1, ior: 1.333, thickness: 2,
    metalness: 0, roughness: kind === 'reflection' ? .13 : .041, transparent: true, depthWrite: true,
  })
  // Three's slab model exits through a parallel face. Trace a second curved
  // interface for the drop, then project the outgoing ray onto the pond plate.
  material.onBeforeCompile = shader => {
    shader.uniforms.pondPlate = { value: pond }
    shader.uniforms.pondCenter = { value: pondCenter }
    const volume = ShaderChunk.transmission_pars_fragment.replace(
      'transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );',
      `vec3 inside = refract(-v, n, 1.0 / ior);
       vec3 exitNormal = normalize(n - 2.0 * dot(n, inside) * inside);
       vec3 outside = refract(inside, -exitNormal, ior);
       vec3 light = textureCubeUV(envMap, envMapRotation * outside, max(.085, roughness)).rgb;
       vec3 up = vec3(0., .81462, .58);
       float down = -dot(up, outside);
       float height = dot(up, refractedRayExit - vec3(0., pondCenter.z, 0.));
       float distanceToBed = clamp((height + 26.) / max(.08, down), 12., 360.);
       vec2 plateUv = 0.5 + (refractedRayExit.xy - pondCenter.xy + outside.xy * distanceToBed) / 256.;
       vec3 paper = texture2D(pondPlate, clamp(plateUv, 0.002, 0.998)).rgb;
       // Clear water against a white room: what comes through is mostly light. The
       // studio's dark flags survive only as soft bands, not as a grey body.
       vec3 studio = .36 + .68 * min(light, vec3(1.12));
       // Below the waterline the ray sees the lit bed. At grazing angles the
       // reimaged studio and its dark flags return through the far interface.
       vec3 bed = paper * mix(studio, vec3(.97, .98, 1.), .38 * smoothstep(.04, .74, down));
       vec3 through = mix(studio, bed, smoothstep(-.2, .12, down));
       // Only where the surface turns away from the eye does the drop go dark:
       // a thin rim, which is what outlines real water against a pale ground.
       float facing = abs(dot(n, v));
       through *= mix(.18, 1., smoothstep(.06, .42, facing));
       transmittedLight = vec4(through, 1.0);`,
    )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <cube_uv_reflection_fragment>', ShaderChunk.cube_uv_reflection_fragment +
        '\nvec4 studioRadiance(sampler2D atlas, vec3 ray, float rough) {\n' +
        'float e = textureCubeUV(atlas, ray, rough).r; return vec4(vec3((exp2(8. * e) - 1.) * .25), 1.); }\n' +
        '#define textureCubeUV studioRadiance\n')
      .replace('#include <transmission_pars_fragment>', 'uniform sampler2D pondPlate;\nuniform vec3 pondCenter;\n' + volume)
    if (kind === 'reflection') {
      // Reflect the image carried by the far interface and its highlights as
      // well as the silhouette. Small slopes on the pond soften that image.
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
         normal.y = -normal.y;
         normal.x += .018 * sin(vWorldPosition.y * .16);
         normal = normalize(normal);`)
    }
    if (kind === 'sheet') {
      // A level sheet is the pond itself. Reveal the page as the disturbed
      // normal returns to the inclination of the undisturbed surface.
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
        'diffuseColor.a *= smoothstep(.004, .32, 1. - dot(normal, vec3(0., .81462, .58)));\n#include <opaque_fragment>')
    }
  }
  material.customProgramCacheKey = () => kind
  return material
}
