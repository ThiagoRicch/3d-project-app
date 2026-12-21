import { useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { CharacterSkin, useManifest } from './assets'
import type { Agent, Crowd } from './crowd'
import { groundY, insideStore } from './layout'
import { PetView } from './Pet'

import { Character } from './Character'
const UMBRELLAS = ['#ff6b9d', '#4fc3f7', '#ffd54f', '#81c784', '#b388ff']

/** `hidden`: quando devolve true a pessoa some da cena (ex.: a atendente com a loja fechada). */
export function PersonView({ agent, step, hidden }: { agent: Agent; step: (dt: number) => void; hidden?: () => boolean }) {
  const root = useRef<THREE.Group>(null)
  const bag = useRef<THREE.Group>(null)
  const umbrella = useRef<THREE.Group>(null)
  const [bubble, setBubble] = useState<string | null>(null)
  const [anim, setAnim] = useState(agent.anim)
  const lastBubble = useRef<string | null>(null)
  const lastAnim = useRef(agent.anim)
  const manifest = useManifest()
  const hasSkin = !!manifest?.models?.['char_' + agent.look.body]
  const umbrellaColor = useMemo(() => UMBRELLAS[agent.id % UMBRELLAS.length], [agent.id])
  const look = agent.look

  useFrame((_, dt0) => {
    const dt = Math.min(dt0, 0.1)
    step(dt)

    if (!root.current) return
    root.current.position.set(agent.x, groundY(agent.x, agent.z), agent.z)
    root.current.rotation.y = agent.heading
    root.current.visible = !hidden?.()
    if (agent.bubble !== lastBubble.current) {
      lastBubble.current = agent.bubble
      setBubble(agent.bubble)
    }
    if (agent.anim !== lastAnim.current) {
      lastAnim.current = agent.anim
      setAnim(agent.anim)
    }
    if (bag.current) bag.current.visible = agent.carrying
    if (umbrella.current) umbrella.current.visible = !!agent.umbrella && !insideStore(agent.x, agent.z)
  })

  return (
    <>
    {agent.pet && <PetView agent={agent} />}
    <group ref={root} scale={look.scale}>
      <CharacterSkin body={look.body} look={look} anim={anim} fallback={<Character agent={agent} />} />
      {/* sacola da loja: no modelo articulado fica na mão; com modelo .glb fica ao lado do quadril */}
      {hasSkin && (
        <group ref={bag} position={[-0.38, 0.55, 0.08]} visible={false}>
          <mesh castShadow>
            <boxGeometry args={[0.24, 0.28, 0.1]} />
            <meshStandardMaterial color="#955cc5" roughness={0.7} />
          </mesh>
        </group>
      )}
      <group ref={umbrella} position={[0.26, 0.3, 0.29]} visible={false}>
        <mesh position={[0, 1.25, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.8, 6]} />
          <meshStandardMaterial color="#555" />
        </mesh>
        <mesh position={[0, 1.7, 0]} castShadow>
          <coneGeometry args={[0.55, 0.22, 16]} />
          <meshStandardMaterial color={umbrellaColor} roughness={0.7} />
        </mesh>
      </group>
      {bubble && (
        <Html position={[0, 2.26, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div className="bubble" data-paid={bubble === 'Pago'}>{bubble}</div>
        </Html>
      )}
    </group>
    </>
  )
}

export function Person({ agent, crowd }: { agent: Agent; crowd: Crowd }) {
  return <PersonView agent={agent} step={(dt) => crowd.advance(agent, dt)} />
}
