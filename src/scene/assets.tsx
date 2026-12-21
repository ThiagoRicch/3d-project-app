import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { useAnimations, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import type { Look, Anim } from './crowd'
import { useSky } from './primitives'

/**
 * PONTE COM A ARTE 3D.
 * A cena funciona com formas simples (placeholders). Quando você colocar um arquivo .glb em
 * public/models/ e listá-lo em public/models/manifest.json, ele substitui o placeholder correspondente
 * automaticamente — sem mexer em código. Veja docs/ASSETS.md para a lista de nomes, tamanhos e regras.
 */
export interface ModelEntry {
  file: string
  /** escala extra aplicada ao modelo (1 = tamanho exato do arquivo, em metros) */
  scale?: number
  offset?: [number, number, number]
  rotationY?: number
}
export interface Manifest {
  version: number
  models: Record<string, ModelEntry>
}

let manifestPromise: Promise<Manifest | null> | null = null
let manifestCache: Manifest | null = null

function loadManifest() {
  manifestPromise ??= fetch('/models/manifest.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? (r.json() as Promise<Manifest>) : null))
    .then((m) => {
      manifestCache = m && typeof m === 'object' && m.models ? m : null
      return manifestCache
    })
    .catch(() => null)
  return manifestPromise
}

export function useManifest(): Manifest | null {
  const [m, setM] = useState<Manifest | null>(manifestCache)
  useEffect(() => {
    let alive = true
    void loadManifest().then((x) => alive && setM(x))
    return () => {
      alive = false
    }
  }, [])
  return m
}

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode; name: string }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    console.warn(`[3D] Não foi possível carregar o modelo "${this.props.name}". Usando o placeholder.`, error)
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

type V3 = [number, number, number]

function GltfProp({ entry }: { entry: ModelEntry }) {
  const gltf = useGLTF('/models/' + entry.file)
  const sky = useSky()
  const { obj, glowing } = useMemo(() => {
    const c = gltf.scene.clone(true)
    const glowing: { m: THREE.MeshStandardMaterial; kind: 'neon' | 'lamp' }[] = []
    c.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      o.castShadow = true
      o.receiveShadow = true
      // materiais cujo nome começa com "neon" ou "lamp" acendem à noite (veja docs/ASSETS.md)
      const base = mesh.material as THREE.MeshStandardMaterial
      const name = (base?.name ?? '').toLowerCase()
      const kind = name.startsWith('neon') ? 'neon' : name.startsWith('lamp') ? 'lamp' : null
      if (kind && 'emissiveIntensity' in base) {
        const m = base.clone()
        m.toneMapped = false
        mesh.material = m
        glowing.push({ m, kind })
      }
    })
    return { obj: c, glowing }
  }, [gltf])
  useFrame(() => {
    for (const g of glowing) {
      g.m.emissiveIntensity = g.kind === 'neon' ? 0.5 + 3 * sky.current.neon : 0.1 + 3.2 * sky.current.lamps
    }
  })
  return <primitive object={obj} scale={entry.scale ?? 1} position={entry.offset ?? [0, 0, 0]} rotation-y={entry.rotationY ?? 0} />
}

/** Objeto da cena: usa o .glb do manifesto se existir; senão desenha o `fallback` (placeholder). */
export function Prop({ name, fallback, position, rotation, scale }: { name: string; fallback: ReactNode; position?: V3; rotation?: V3; scale?: number | V3 }) {
  const manifest = useManifest()
  const entry = manifest?.models?.[name]
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {entry ? (
        <Boundary name={name} fallback={fallback}>
          <Suspense fallback={fallback}>
            <GltfProp entry={entry} />
          </Suspense>
        </Boundary>
      ) : (
        fallback
      )}
    </group>
  )
}

// ----- personagens com esqueleto (opcional) -----

const CLIP_ALIASES: Record<Anim, string[]> = {
  idle: ['idle', 'Idle'],
  walk: ['walk', 'Walk'],
  browse: ['browse', 'Browse', 'idle', 'Idle'],
  pay: ['pay', 'Pay', 'idle', 'Idle'],
}

function GltfCharacter({ entry, look, anim }: { entry: ModelEntry; look: Look; anim: Anim }) {
  const gltf = useGLTF('/models/' + entry.file)
  const group = useRef<THREE.Group>(null)
  const scene = useMemo(() => cloneSkinned(gltf.scene) as THREE.Group, [gltf])
  const { actions } = useAnimations(gltf.animations, group)

  // pinta peças pelo NOME do material: "shirt", "pants", "hair" (veja docs/ASSETS.md)
  useEffect(() => {
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      const base = mesh.material as THREE.MeshStandardMaterial
      const n = (base.name ?? '').toLowerCase()
      const tint = n.includes('shirt') ? look.shirt : n.includes('pants') ? look.pants : n.includes('hair') ? look.hair : null
      if (tint) {
        const m = base.clone()
        m.color.set(tint)
        mesh.material = m
      }
    })
  }, [scene, look])

  const current = useRef<THREE.AnimationAction | null>(null)
  useEffect(() => {
    const clip = CLIP_ALIASES[anim].find((n) => actions[n])
    const next = clip ? actions[clip] : null
    if (!next || next === current.current) return
    next.reset().fadeIn(0.25).play()
    current.current?.fadeOut(0.25)
    current.current = next
  }, [anim, actions])

  return (
    <group ref={group}>
      <primitive object={scene} scale={entry.scale ?? 1} position={entry.offset ?? [0, 0, 0]} rotation-y={entry.rotationY ?? 0} />
    </group>
  )
}

/** Corpo do personagem vindo do manifesto (char_adult_m, char_adult_f, char_child, char_elder), ou o placeholder. */
export function CharacterSkin({ body, look, anim, fallback }: { body: string; look: Look; anim: Anim; fallback: ReactNode }) {
  const manifest = useManifest()
  const entry = manifest?.models?.['char_' + body]
  if (!entry) return <>{fallback}</>
  return (
    <Boundary name={'char_' + body} fallback={fallback}>
      <Suspense fallback={fallback}>
        <GltfCharacter entry={entry} look={look} anim={anim} />
      </Suspense>
    </Boundary>
  )
}
