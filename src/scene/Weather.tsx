import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useSky } from './primitives'

const VERT = /* glsl */ `
  attribute vec3 aBase;
  attribute float aEnd;
  uniform float uTime;
  uniform float uAlpha;
  varying float vA;
  void main() {
    float speed = 15.0 + fract(aBase.x * 13.7) * 7.0;
    float y = mod(aBase.y - uTime * speed, 16.0);
    vec3 p = vec3(aBase.x + y * 0.12, y, aBase.z);
    p.y += aEnd * 0.35;
    p.x += aEnd * 0.042;
    bool overShop = abs(aBase.x) < 6.3 && aBase.z > -5.4 && aBase.z < 4.3;
    vA = overShop ? 0.0 : 0.48 * uAlpha * (0.5 + 0.5 * fract(aBase.z * 7.3));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`
const FRAG = /* glsl */ `
  varying float vA;
  void main() { gl_FragColor = vec4(0.85, 0.92, 1.0, vA); }
`

/** Chuva: 2.600 gotas desenhadas na GPU (o movimento é calculado no shader, custo quase zero no JavaScript). */
export function Rain() {
  const ref = useRef<THREE.LineSegments>(null)
  const mat = useRef<THREE.ShaderMaterial>(null)
  const sky = useSky()
  const { geometry, uniforms } = useMemo(() => {
    const drops = 1700
    const base = new Float32Array(drops * 2 * 3)
    const end = new Float32Array(drops * 2)
    const pos = new Float32Array(drops * 2 * 3)
    for (let i = 0; i < drops; i++) {
      const x = (Math.random() - 0.5) * 56
      const y = Math.random() * 16
      const z = Math.random() * 38 - 16
      for (let v = 0; v < 2; v++) {
        const k = (i * 2 + v) * 3
        base[k] = x
        base[k + 1] = y
        base[k + 2] = z
        end[i * 2 + v] = v
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aBase', new THREE.BufferAttribute(base, 3))
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1))
    return { geometry: g, uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 } } }
  }, [])

  useFrame((state) => {
    const r = sky.current.rain
    // atualiza pelo material (e não pelo objeto original): o React Three Fiber pode ter copiado os uniforms
    const u = mat.current?.uniforms
    if (u) {
      u.uTime.value = state.clock.elapsedTime
      u.uAlpha.value = r
    }
    if (ref.current) ref.current.visible = r > 0.02
  })

  return (
    <lineSegments ref={ref} geometry={geometry} frustumCulled={false} visible={false} renderOrder={5}>
      <shaderMaterial ref={mat} vertexShader={VERT} fragmentShader={FRAG} uniforms={uniforms} transparent depthWrite={false} />
    </lineSegments>
  )
}

const PUDDLES: [number, number, number, number][] = [
  [-8, 5.4, 1.3, 0.7],
  [-1, 6.1, 1.0, 0.6],
  [6, 5.2, 1.4, 0.8],
  [12, 6.0, 1.1, 0.6],
  [-12, 9.4, 2.2, 1.0],
  [2, 10.8, 2.6, 1.1],
  [14, 9.2, 2.0, 0.9],
]

/** Poças que aparecem (e brilham) quando chove. */
export function Puddles() {
  const group = useRef<THREE.Group>(null)
  const sky = useSky()
  const mats = useRef<THREE.MeshStandardMaterial[]>([])
  useFrame(() => {
    const r = sky.current.rain
    if (group.current) group.current.visible = r > 0.05
    mats.current.forEach((m) => {
      if (m) m.opacity = Math.min(0.6, r * 0.7)
    })
  })
  return (
    <group ref={group} visible={false}>
      {PUDDLES.map(([x, z, sx, sz], i) => (
        <mesh key={i} position={[x, z > 7 ? 0.05 : 0.075, z]} rotation={[-Math.PI / 2, 0, 0]} scale={[sx, sz, 1]} renderOrder={2}>
          <circleGeometry args={[1, 20]} />
          <meshStandardMaterial
            ref={(el) => {
              if (el) mats.current[i] = el
            }}
            color="#a9bdf0"
            roughness={0.05}
            metalness={0.85}
            transparent
            opacity={0}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  )
}
