// The Atlantic: a shader-driven water plane with moving swell, sun glint and
// a foam line where it meets the land.
import * as THREE from 'three'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MAP_W, MAP_D, WATER_Y } from './terrain'

// The water plane reaches far past the sheet on every side (east: the Atlantic never ends;
// north/south/west: the wide pan limit and the real northern shore mean the view can look well
// beyond the sheet edge, and lakes touching the edge must have water under them). The mask
// sampler clamps at the edges, so the edge pixels simply continue outward.
const EAST_EXTENT = 1500
const WEST_EXTENT = 700
const OCEAN_D = MAP_D * 3
const OCEAN_W = MAP_W + EAST_EXTENT + WEST_EXTENT
const OCEAN_CX = (EAST_EXTENT - WEST_EXTENT) / 2

const vertexShader = /* glsl */`
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const fragmentShader = /* glsl */`
  uniform float uTime;
  uniform vec3 uShallow;
  uniform vec3 uDeep;
  uniform vec3 uFoam;
  uniform vec3 uSunDir;
  uniform sampler2D uLandMask;
  uniform sampler2D uLandSharp;
  uniform float uMapW;
  uniform float uMapD;

  // World XZ -> sheet UV (u west->east, v north->south), matching toSheet() in terrain.ts.
  vec2 toSheetUv(vec2 worldXZ) {
    return worldXZ / vec2(uMapW, uMapD) + 0.5;
  }
  varying vec2 vUv;
  varying vec3 vWorld;

  float wave(vec2 p, float t) {
    return sin(p.x * 0.9 + t * 0.6) * 0.5 + sin(p.y * 1.3 - t * 0.45) * 0.35 + sin((p.x + p.y) * 0.55 + t * 0.3) * 0.25;
  }

  void main() {
    // Sample the (blurred) land mask so the water knows where the coast is. The mask
    // texture has flipY = false, so sheet uv indexes it directly; past the east edge the
    // sampler clamps to the edge pixel, which is water.
    // The blurred mask gives a soft foam line; the sharp one decides how deep the
    // water is, so a lake is the same blue as the open sea, not a cream halo.
    float land = texture2D(uLandMask, toSheetUv(vWorld.xz)).r;
    float sharp = texture2D(uLandSharp, toSheetUv(vWorld.xz)).r;
    // East of the sheet is open Atlantic: the clamped edge column would otherwise read as land
    // wherever the northern land touches the east edge (a pale foam band across the sea).
    float eastOpen = step(1.0, toSheetUv(vWorld.xz).x);
    land *= 1.0 - eastOpen;
    sharp *= 1.0 - eastOpen;

    float w = wave(vWorld.xz * 0.9, uTime);
    // Fine, fast texture rather than wide bands: a low-frequency modulation here
    // turns every shoreline into a striped ribbon.
    float foam = smoothstep(0.34, 0.72, land) * (0.9 + 0.1 * sin(uTime * 2.4 + vWorld.x * 5.0 + vWorld.z * 4.0));

    float depth = smoothstep(0.0, 0.42, sharp);
    vec3 color = mix(uShallow, uDeep, depth);
    color = mix(color, uFoam, foam * 0.55);

    // Sun glint on the swell.
    vec3 n = normalize(vec3(w * 0.10, 1.0, w * 0.07));
    float spec = pow(max(dot(reflect(-uSunDir, n), normalize(cameraPosition - vWorld)), 0.0), 48.0);
    color += vec3(1.0, 0.93, 0.78) * spec * 0.30 * (1.0 - depth * 0.4);

    // Subtle banding, like an old map's engraved water.
    color += vec3(0.006, 0.008, 0.010) * sin(vWorld.z * 0.9 + uTime * 0.16) * (0.25 + depth * 0.35);

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`

export default function Ocean({ landMask, landSharp, sunDir }: { landMask: THREE.Texture; landSharp: THREE.Texture; sunDir: THREE.Vector3 }) {
  const matRef = useRef<THREE.ShaderMaterial>(null)
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uShallow: { value: new THREE.Color('#4d7f93') },
      uDeep: { value: new THREE.Color('#1b3448') },
      uFoam: { value: new THREE.Color('#e6dfc8') },
      uSunDir: { value: sunDir.clone() },
      uLandMask: { value: landMask },
      uLandSharp: { value: landSharp },
      uMapW: { value: MAP_W },
      uMapD: { value: MAP_D },
    }),
    [landMask, landSharp, sunDir],
  )

  useFrame((state) => {
    if (matRef.current) matRef.current.uniforms.uTime.value = state.clock.elapsedTime
  })

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[OCEAN_CX, WATER_Y, 0]} receiveShadow={false}>
      <planeGeometry args={[OCEAN_W, OCEAN_D, 1, 1]} />
      <shaderMaterial ref={matRef} args={[{ uniforms, vertexShader, fragmentShader }]} />
    </mesh>
  )
}
