import { useEffect, useMemo, useRef } from 'react'
import * as T from 'three'
import { useFrame } from '@react-three/fiber'
import type { Crowd } from './crowd'
import { ROOF } from './layout'
import { Model } from './model'
import { interiorLight, sceneStore } from './sceneState'
import { Box, Bulb } from './primitives'

const frame = '#1d324b',
  stone = '#f3e6d5',
  oak = '#c98a51',
  lilac = '#8658be'

function exterior() {
  const m = new Model()
  m.box(stone, 0, 3.46, ROOF.centerZ, ROOF.width, 0.27, ROOF.depth)
  m.box('#d2d9dd', 0, 3.606, ROOF.centerZ, ROOF.width - 0.42, 0.04, ROOF.depth - 0.44)
  m.box(lilac, 0.99, 2.99, 4.11, 10.27, 0.72, 0.22)
  m.box(frame, 6.1, 2.99, -0.5, 0.16, 0.72, 9.2)
  for (const x of [-6.1, 6.09]) m.box(stone, x, 1.72, 4.09, 0.25, 3.34, 0.39)
  for (const x of [-4.19, -2.22, -0.2, 1.9, 4.1, 6]) m.box(frame, x, 1.36, 4.08, 0.068, 2.56, 0.085)
  for (const z of [-4.96, -2.7, -0.45, 1.8, 4]) m.box(frame, 6.08, 1.36, z, 0.085, 2.56, 0.068)
  for (const x of [1.89, 4.11]) m.box(stone, x, 1.36, 4.13, 0.17, 2.64, 0.32)
  m.box(stone, 3, 2.62, 4.13, 2.39, 0.13, 0.32)
  m.box('#864d2d', -5.13, 1.68, 4, 1.87, 3.28, 0.15)
  for (let i = 0; i < 13; i++) m.box(oak, -5.96 + i * 0.141, 1.7, 4.11, 0.075, 3.26, 0.18)
  return m.build()
}

function furnishings() {
  const m = new Model()
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 9; j++) m.box('#e7d5ba', i - 5.5, 0.145, j - 4.5, 0.994, 0.018, 0.994)
  }
  for (let i = 0; i < 24; i++) m.box(oak, 2.42 + i * 0.15, 1.7, -4.919, 0.09, 3.22, 0.14)
  m.box(lilac, -6.0, 2.84, -0.5, 0.13, 0.79, 9.25)
  m.box(lilac, 0, 2.84, -4.96, 12, 0.79, 0.15)
  for (let i = 0; i < 24; i++) m.box(oak, 3.14 + i * 0.117, 0.65, -1.1, 0.069, 0.958, 0.055)
  // Expositor central com capas em pé e pilhas de cadernos.
  const colors = ['#1a7585', '#dd6c43', '#edbc50', '#577abc', '#c75254', '#709d70']
  m.box('#ae7049', -1, 0.56, -1.25, 2.55, 0.81, 1.03)
  m.box('#f3cf91', -1, 0.99, -1.25, 2.74, 0.1, 1.18)
  m.box('#694e41', -1, 0.64, -0.727, 2.33, 0.33, 0.024)
  for (let i = 0; i < 6; i++) {
    const x = -2.04 + i * 0.415
    m.box(colors[i], x, 1.251, -1.51, 0.371, 0.43, 0.064)
    m.box('#fef1d4', x, 1.34, -1.47, 0.18, 0.071, 0.012)
    for (let j = 0; j < 3; j++) {
      m.box(colors[(i + j + 1) % 6], x, 1.07 + 0.054 * j, -1.02, 0.352, 0.054, 0.45)
      m.box('#fdf2e4', x, 1.07 + 0.054 * j, -0.793, 0.33, 0.031, 0.014)
      m.box(colors[(i + j) % 6], x, 0.52 + 0.079 * j, -0.702, 0.332, 0.065, 0.072)
    }
  }
  for (const x of [-3.6, -3.11, -2.62]) {
    for (let i = 0; i < 4; i++) m.box([lilac, stone, '#b55539', '#40938e'][i], x, 0.565 + 0.064 * i, 2.03, 0.34, 0.059, 0.45)
  }
  for (const x of [-2.22, 5.12]) {
    const width = x > 0 ? 1.64 : 5.95
    m.box(stone, x, 0.237, 4.475, width, 0.38, 0.62)
    m.box('#67503a', x, 0.426, 4.475, width - 0.12, 0.014, 0.5)
    for (let i = 0; i < Math.floor(width * 4); i++) {
      const pos = x - width / 2 + 0.22 + i * 0.248
      m.oval(i % 2 ? '#7e9d49' : '#4a804d', pos, 0.55, 4.48, 0.195, 0.183 + 0.036 * (i % 3), 0.236)
    }
  }
  return m.build()
}

function lettering(text: string) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 160
  const g = c.getContext('2d')!
  g.font = 'bold 125px "DM Sans Variable", sans-serif'
  g.fillStyle = '#fffaf2'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, 512, 82, 1000)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function Architecture({ name, crowd }: { name: string; crowd: Crowd }) {
  const shell = useMemo(exterior, [])
  const interior = useMemo(furnishings, [])
  const logo = useMemo(() => lettering(name), [name])
  useEffect(() => () => logo.dispose(), [logo])
  const cover = useRef<T.Group>(null)
  const wall = useRef<T.MeshStandardMaterial>(null)
  const glass = useMemo(
    () => new T.MeshStandardMaterial({ transparent: true, color: '#a6e1ff', roughness: 0.16, depthWrite: false }),
    [],
  )
  useEffect(() => () => glass.dispose(), [glass])
  const sign = useRef<T.MeshBasicMaterial>(null)
  const wallSign = useRef<T.MeshBasicMaterial>(null)
  const opacity = useRef(0)
  const left = useRef<T.Group>(null)
  const right = useRef<T.Group>(null)
  useFrame((_, dt) => {
    const view = sceneStore.get().view
    const goal = view === 'Bairro' || view === 'Fachada' ? 1 : 0
    if (goal || opacity.current > 0) {
      const nearby = crowd.list().some((a) => Math.abs(a.x - 3) < 1.1 && Math.abs(a.z - 4) < 1.38)
      left.current!.position.x = T.MathUtils.damp(left.current!.position.x, nearby ? 2.06 : 2.98, 9, dt)
      right.current!.position.x = 6 - left.current!.position.x
    }
    const diff = goal - opacity.current
    if (Math.abs(diff) < 0.002 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) opacity.current = goal
    else opacity.current += diff * (1 - Math.exp(-7 * dt))
    const a = opacity.current
    cover.current!.visible = a > 0
    wall.current!.opacity = a
    wall.current!.depthWrite = a > 0.6
    glass.opacity = 0.16 * a
    sign.current!.opacity = a
    // letreiros: apagados (escuros) com a loja fechada
    const glow = 0.22 + 0.78 * interiorLight.level
    sign.current!.color.setScalar(glow)
    wallSign.current?.color.setScalar(glow)
  })
  return (
    <>
      <mesh geometry={interior} receiveShadow castShadow>
        <meshStandardMaterial vertexColors />
      </mesh>
      <mesh position={[-5.92, 2.83, -0.42]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[5.1, 0.78]} />
        <meshBasicMaterial ref={wallSign} map={logo} transparent />
      </mesh>
      {[-3.5, -0.8, 1.9, 4.55].map((x) => (
        <group key={x} position={[x, 3.32, -3.76]}>
          <Box size={[0.024, 0.54, 0.024]} position={[0, -0.27, 0]} color={frame} />
          <mesh position-y={-0.56}>
            <cylinderGeometry args={[0.112, 0.27, 0.182, 24]} />
            <meshStandardMaterial color="#e3af64" />
          </mesh>
          <Bulb position={[0, -0.641, 0]} radius={0.109} indoor />
        </group>
      ))}
      <group ref={cover} visible={false}>
        {[-1, 1].map((side) => (
          <group key={side} ref={side === 1 ? right : left} position={[3 + side * 0.02, 0, 4.17]}>
            <mesh material={glass} position={[side * 0.5, 1.36, 0]}>
              <planeGeometry args={[1, 2.52]} />
            </mesh>
            <mesh position-y={1.36}>
              <boxGeometry args={[0.055, 2.52, 0.069]} />
              <meshStandardMaterial color={frame} />
            </mesh>
            <Box position={[side * 0.11, 1.15, 0.068]} size={[0.035, 0.72, 0.052]} color={frame} />
          </group>
        ))}
        <mesh geometry={shell} receiveShadow renderOrder={2}>
          <meshStandardMaterial ref={wall} vertexColors transparent />
        </mesh>
        <mesh position={[1, 2.99, 4.23]} renderOrder={3}>
          <planeGeometry args={[4.3, 0.65]} />
          <meshBasicMaterial ref={sign} map={logo} transparent depthWrite={false} />
        </mesh>
        <mesh material={glass} position={[-1.1, 1.41, 4.08]}>
          <planeGeometry args={[6.14, 2.47]} />
        </mesh>
        <mesh material={glass} position={[5.08, 1.41, 4.08]}>
          <planeGeometry args={[2, 2.47]} />
        </mesh>
        <mesh material={glass} position={[6.08, 1.41, -0.5]} rotation-y={Math.PI / 2}>
          <planeGeometry args={[9.1, 2.47]} />
        </mesh>
      </group>
    </>
  )
}
