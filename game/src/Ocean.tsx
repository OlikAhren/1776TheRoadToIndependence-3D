// The Atlantic: a shader-driven water plane with moving swell, sun glint and
// a foam line where it meets the land.
import * as THREE from 'three'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MAP_W, MAP_D, MAP_U0, MAP_U1, MAP_V0, MAP_V1, WATER_Y, GRID_U0, GRID_U1, GRID_V0, GRID_V1 } from './terrain'

// The water plane spans the sheet's width and depth but is stretched far to the
// east, so the Atlantic never ends. Its west edge sits on the sheet's west edge.
const EAST_EXTENT = 1500
const OCEAN_W = MAP_W / 2 + EAST_EXTENT
const OCEAN_CX = (EAST_EXTENT - MAP_W / 2) / 2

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
  uniform float uMapW;
  uniform float uMapD;
  uniform float uMapU0;
  uniform float uMapU1;
  uniform float uMapV0;
  uniform float uMapV1;
  uniform float uGridU0;
  uniform float uGridU1;
  uniform float uGridV0;
  uniform float uGridV1;

  // World XZ -> normalised map UV, matching toMap() in terrain.ts.
  vec2 toMapUv(vec2 worldXZ) {
    vec2 w = worldXZ / vec2(uMapW, uMapD) + 0.5;
    return vec2(uMapU0 + w.x * (uMapU1 - uMapU0), uMapV0 + w.y * (uMapV1 - uMapV0));
  }
  varying vec2 vUv;
  varying vec3 vWorld;

  float wave(vec2 p, float t) {
    return sin(p.x * 0.9 + t * 0.6) * 0.5 + sin(p.y * 1.3 - t * 0.45) * 0.35 + sin((p.x + p.y) * 0.55 + t * 0.3) * 0.25;
  }

  void main() {
    // Sample the land mask so the water knows where the coast is. The mask
    // texture is generated over the height-field grid, which reaches further
    // than the mapping reference, so convert world -> normalised map -> grid UV.
    vec2 mapN = toMapUv(vWorld.xz);
    vec2 maskUv = vec2((mapN.x - uGridU0) / (uGridU1 - uGridU0), (mapN.y - uGridV0) / (uGridV1 - uGridV0));
    float land = texture2D(uLandMask, maskUv).r;

    float w = wave(vWorld.xz * 0.35, uTime);
    float foam = smoothstep(0.06, 0.5, land) * (0.55 + 0.45 * sin(uTime * 1.6 + vWorld.x * 0.3 + vWorld.z * 0.2));

    float depth = smoothstep(0.0, 0.42, land);
    vec3 color = mix(uShallow, uDeep, depth);
    color = mix(color, uFoam, foam * 0.55);

    // Sun glint on the swell.
    vec3 n = normalize(vec3(w * 0.25, 1.0, w * 0.18));
    float spec = pow(max(dot(reflect(-uSunDir, n), normalize(cameraPosition - vWorld)), 0.0), 48.0);
    color += vec3(1.0, 0.93, 0.78) * spec * 0.55 * (1.0 - depth * 0.4);

    // Subtle banding, like an old map's engraved water.
    color += vec3(0.012, 0.018, 0.022) * sin(vWorld.z * 0.55 + uTime * 0.16) * (0.25 + depth * 0.35);

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`

export default function Ocean({ landMask, sunDir }: { landMask: THREE.Texture; sunDir: THREE.Vector3 }) {
  const matRef = useRef<THREE.ShaderMaterial>(null)
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uShallow: { value: new THREE.Color('#4d7f93') },
      uDeep: { value: new THREE.Color('#1b3448') },
      uFoam: { value: new THREE.Color('#e6dfc8') },
      uSunDir: { value: sunDir.clone() },
      uLandMask: { value: landMask },
      uMapW: { value: MAP_W },
      uMapD: { value: MAP_D },
      uMapU0: { value: MAP_U0 },
      uMapU1: { value: MAP_U1 },
      uMapV0: { value: MAP_V0 },
      uMapV1: { value: MAP_V1 },
      uGridU0: { value: GRID_U0 },
      uGridU1: { value: GRID_U1 },
      uGridV0: { value: GRID_V0 },
      uGridV1: { value: GRID_V1 },
    }),
    [landMask, sunDir],
  )

  useFrame((state) => {
    if (matRef.current) matRef.current.uniforms.uTime.value = state.clock.elapsedTime
  })

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[OCEAN_CX, WATER_Y, 0]} receiveShadow>
      <planeGeometry args={[OCEAN_W, MAP_D, 1, 1]} />
      <shaderMaterial ref={matRef} args={[{ uniforms, vertexShader, fragmentShader }]} />
    </mesh>
  )
}
