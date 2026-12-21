import { Suspense, useRef, useSyncExternalStore } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { computeSky, type Sky } from './dayNight'
import { Crowd } from './crowd'
import { Lighting } from './Lighting'
import { Person } from './Person'
import { SkyContext, useSky } from './primitives'
import { Attendant, StoreBuilding } from './StoreBuilding'
import { Puddles, Rain } from './Weather'
import { World } from './World'
import { isRainingNow, isStoreOpenNow, sceneStore } from './sceneState'

/** Desenha todas as pessoas e mantém o fluxo: abre vagas na fila de espera e mantém os pedestres. */
function CrowdLayer({ crowd }: { crowd: Crowd }) {
  useSyncExternalStore(crowd.subscribe, crowd.getVersion)
  useFrame(() => {
    // loja fechada: ninguém dentro nem em volta; só os veículos continuam circulando
    crowd.update(isRainingNow(), isStoreOpenNow())
  })
  return (
    <>
      {crowd.list().map((a) => (
        <Person key={a.id} agent={a} crowd={crowd} />
      ))}
    </>
  )
}

// Cada vista define o alvo, a direção e o espaço visível em metros.
const views = {
  Loja: { target: [0, 1.35, 0.7], direction: [15, 17, 21], width: 21, height: 16 },
  Fachada: { target: [0, 1.26, 1.8], direction: [7.7, 5.7, 26], width: 18, height: 10 },
  Bairro: { target: [0, 0, 1], direction: [12, 18, 24], width: 43, height: 33 },
  Balcão: { target: [4.3, 1.2, -1.85], direction: [13, 8, 22], width: 4.4, height: 3.4 },
}

function CameraRig() {
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null)
  const { camera, size } = useThree()
  const previous = useRef('')
  const moving = useRef(false)
  const adjusted = useRef(false)
  const destination = useRef(new THREE.Vector3())
  const focus = useRef(new THREE.Vector3())
  useFrame((_, dt) => {
    const control = controls.current
    if (!control) return
    const { view, cameraRevision } = sceneStore.get()
    const preset = views[view]
    const zoom = Math.min(size.width / preset.width, size.height / preset.height, 310)
    const key = view + ':' + cameraRevision
    const first = !previous.current
    if (key !== previous.current) {
      adjusted.current = false
      previous.current = key
      moving.current = true
      focus.current.fromArray(preset.target)
      destination.current.fromArray(preset.direction).setLength(66).add(focus.current)
    }
    const t = control.target
    // Redimensionar os painéis preserva a posição escolhida pelo usuário.
    if (!adjusted.current && Math.abs(camera.zoom - zoom) > 0.1) moving.current = true
    if (moving.current) {
      const snap =
        first ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        (Math.abs(camera.zoom - zoom) < 0.1 &&
          t.distanceToSquared(focus.current) < 0.0001 &&
          camera.position.distanceToSquared(destination.current) < 0.001)
      const k = snap ? 1 : 1 - Math.exp(-5 * dt)
      camera.position.lerp(destination.current, k)
      t.lerp(focus.current, k)
      camera.zoom += (zoom - camera.zoom) * k
      camera.updateProjectionMatrix()
      moving.current = !snap
      control.update()
    }
    // A câmera ortográfica recorta as ruas à frente do caixa em primeiro plano.
    const near = view === 'Balcão' && camera.zoom > zoom * 0.78 ? camera.position.distanceTo(t) - 3.6 : 0.1
    if (Math.abs(camera.near - near) > 0.001) {
      camera.near = near
      camera.updateProjectionMatrix()
    }
    const cx = THREE.MathUtils.clamp(t.x, -16, 16)
    const cz = THREE.MathUtils.clamp(t.z, -10, 12)
    camera.position.x += cx - t.x
    camera.position.z += cz - t.z
    t.set(cx, t.y, cz)
  })
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.12}
      onStart={() => {
        adjusted.current = true
        moving.current = false
      }}
      minZoom={Math.min(size.width / 43, size.height / 33, 22)}
      maxZoom={310}
      minPolarAngle={0.45}
      maxPolarAngle={1.38}
      minAzimuthAngle={0.02}
      maxAzimuthAngle={1.55}
      screenSpacePanning={false}
    />
  )
}

function Effects() {
  const sky = useSky()
  const bloom = useRef<{ intensity: number } | null>(null)
  useFrame(() => {
    if (bloom.current) bloom.current.intensity = sky.current.bloom
  })
  return (
    <EffectComposer multisampling={2}>
      <Bloom ref={bloom as never} mipmapBlur luminanceThreshold={0.75} luminanceSmoothing={0.2} intensity={0.8} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  )
}

export function Scene({ crowd, boxes, storeName }: { crowd: Crowd; boxes: number; storeName: string }) {
  const skyRef = useRef<Sky>(computeSky(12, 5.5, 18.5, 0))
  return (
    <div className="stage-canvas">
      <Canvas
        shadows={{ type: THREE.PCFShadowMap }}
        dpr={[1, 1.5]}
        orthographic
        camera={{ position: [18, 15, 18], zoom: 40, near: 0.1, far: 220 }}
        gl={{ antialias: false, powerPreference: 'high-performance', toneMapping: THREE.NoToneMapping }}
      >
        <SkyContext.Provider value={skyRef}>
          <Lighting skyRef={skyRef} />
          <Suspense fallback={null}>
            <World />
            <StoreBuilding crowd={crowd} boxes={boxes} storeName={storeName} />
            <Attendant crowd={crowd} />
            <CrowdLayer crowd={crowd} />
            <Rain />
            <Puddles />
          </Suspense>
          <CameraRig />

          <Effects />
        </SkyContext.Provider>
      </Canvas>
    </div>
  )
}
