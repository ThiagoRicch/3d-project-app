import { createContext, useContext, useRef, type MutableRefObject, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { computeSky, type Sky } from './dayNight'
import { interiorLight } from './sceneState'

/** O céu atual (hora, luz, chuva) fica numa ref compartilhada: quem precisa lê a cada frame sem re-renderizar. */
export const SkyContext = createContext<MutableRefObject<Sky>>({ current: computeSky(12, 5.5, 18.5, 0) })
export const useSky = () => useContext(SkyContext)

type V3 = [number, number, number]

interface BoxProps {
  size: V3
  position?: V3
  rotation?: V3
  color?: string
  emissive?: string
  emissiveIntensity?: number
  cast?: boolean
  receive?: boolean
  roughness?: number
  metalness?: number
  opacity?: number
  children?: ReactNode
}

/** Caixa de cor chapada: o "tijolo" dos placeholders (estilo massinha). */
export function Box({
  size,
  position,
  rotation,
  color = '#cccccc',
  emissive,
  emissiveIntensity = 1,
  cast = true,
  receive = true,
  roughness = 0.85,
  metalness = 0,
  opacity = 1,
  children,
}: BoxProps) {
  return (
    <mesh position={position} rotation={rotation} castShadow={cast} receiveShadow={receive}>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={color}
        roughness={roughness}
        metalness={metalness}
        emissive={emissive ?? '#000000'}
        emissiveIntensity={emissiveIntensity}
        transparent={opacity < 1}
        opacity={opacity}
      />
      {children}
    </mesh>
  )
}

/** Barra de neon: brilha mais à noite (o Bloom transforma isso em halo). */
export function Neon({ size, position, rotation, color = '#b44cff', min = 0.5, max = 3.4 }: { size: V3; position: V3; rotation?: V3; color?: string; min?: number; max?: number }) {
  const mat = useRef<THREE.MeshStandardMaterial>(null)
  const sky = useSky()
  useFrame(() => {
    if (mat.current) mat.current.emissiveIntensity = min + (max - min) * sky.current.neon
  })
  return (
    <mesh position={position} rotation={rotation}>
      <boxGeometry args={size} />
      <meshStandardMaterial ref={mat} color="#150c2a" emissive={color} emissiveIntensity={1} toneMapped={false} />
    </mesh>
  )
}

/** Luz pontual que acende conforme os postes/lâmpadas devem ficar ligados. */
export function LampLight({
  position,
  color = '#ffd9a0',
  max = 30,
  distance = 9,
  always = 0,
  indoor = false,
}: {
  position: V3
  color?: string
  max?: number
  distance?: number
  always?: number
  /** luz da loja: apaga junto com as luzes de dentro quando a loja fecha */
  indoor?: boolean
}) {
  const ref = useRef<THREE.PointLight>(null)
  const sky = useSky()
  useFrame(() => {
    if (ref.current) ref.current.intensity = max * Math.max(always, sky.current.lamps) * (indoor ? interiorLight.level : 1)
  })
  return <pointLight ref={ref} position={position} color={color} distance={distance} decay={2} intensity={0} />
}

/** Esfera/lâmpada que acende junto com os postes. */
export function Bulb({ position, radius = 0.18, color = '#ffe3b0', indoor = false }: { position: V3; radius?: number; color?: string; indoor?: boolean }) {
  const mat = useRef<THREE.MeshStandardMaterial>(null)
  const sky = useSky()
  useFrame(() => {
    if (!mat.current) return
    const on = 0.1 + 3.2 * sky.current.lamps
    // lâmpada de dentro da loja: com a loja fechada fica apagada (só um brilho mínimo de vidro)
    mat.current.emissiveIntensity = indoor ? 0.015 + (on - 0.015) * interiorLight.level : on
  })
  return (
    <mesh position={position}>
      <sphereGeometry args={[radius, 12, 10]} />
      <meshStandardMaterial ref={mat} color="#fff6e0" emissive={color} emissiveIntensity={0.1} toneMapped={false} />
    </mesh>
  )
}
