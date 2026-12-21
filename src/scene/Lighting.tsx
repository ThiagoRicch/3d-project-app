import { useEffect, useRef, type MutableRefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { computeSky, type Sky } from './dayNight'
import { advanceClock, currentHour, rainLevelNow, sceneStore } from './sceneState'

/**
 * Coração do ciclo dia/noite: a cada frame calcula o céu (hora real de São Paulo ou a escolhida
 * no painel de teste) e aplica nas luzes, no fundo e na chuva. Escreve o resultado em `skyRef`
 * para que lâmpadas, neon e chuva reajam sem re-renderizar o React.
 */
export function Lighting({ skyRef }: { skyRef: MutableRefObject<Sky> }) {
  const { scene } = useThree()
  const sun = useRef<THREE.DirectionalLight>(null)
  const moon = useRef<THREE.DirectionalLight>(null)
  const ambient = useRef<THREE.AmbientLight>(null)
  const rain = useRef(0)

  // só em desenvolvimento: deixa inspecionar a cena pelo console do navegador (window.__scene)
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __scene?: THREE.Scene }).__scene = scene
  }, [scene])

  useFrame((_, dt0) => {
    const dt = Math.min(dt0, 0.1)
    advanceClock(dt)
    const s = sceneStore.get()
    rain.current += (rainLevelNow() - rain.current) * Math.min(1, dt * 0.6) // chuva entra e sai devagar
    const sky = computeSky(currentHour(), s.sunrise, s.sunset, rain.current)
    skyRef.current = sky

    const bg = scene.background as THREE.Color | null
    if (bg) bg.setRGB(sky.skyColor[0], sky.skyColor[1], sky.skyColor[2])
    if (sun.current) {
      sun.current.position.set(sky.sunDir[0] * 30, sky.sunDir[1] * 30, sky.sunDir[2] * 30)
      sun.current.intensity = sky.sunIntensity
      sun.current.color.setRGB(...sky.sunColor)
    }
    if (moon.current) moon.current.intensity = sky.moonIntensity
    if (ambient.current) {
      ambient.current.intensity = sky.ambientIntensity
      ambient.current.color.setRGB(...sky.ambientColor)
    }
  })

  return (
    <>
      <color attach="background" args={['#0b0820']} />
      <ambientLight ref={ambient} intensity={0.6} />
      <directionalLight
        ref={sun}
        castShadow
        position={[20, 25, 15]}
        intensity={2}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={24}
        shadow-camera-bottom={-24}
        shadow-camera-near={1}
        shadow-camera-far={90}
        shadow-bias={-0.0006}
        shadow-normalBias={0.04}
      />
      {/* luar: luz azulada fraca, sem sombra, só para não ficar tudo preto */}
      <directionalLight ref={moon} position={[-12, 18, 10]} color="#7f8cff" intensity={0.3} />
    </>
  )
}
