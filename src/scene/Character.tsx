import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import type { Agent } from './crowd'
import { Model } from './model'
import { insideStore } from './layout'

const skins = ['#ac6641', '#ecb189', '#c2825a', '#75452e', '#f2c6a2']
const white = '#faf5eb'
const ink = '#21365a'

function skeleton({ look, id }: Agent) {
  const skin = skins[id % skins.length]
  const { shirt, pants, hair, hairStyle, accessory, body } = look
  const slim = body === 'adult_f'
  const shoulder = slim ? 0.183 : 0.212
  const cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 })
  const root = new T.Group()
  const model = new Model()
  const pieces: T.Mesh[] = []
  function joint(parent: T.Object3D, x: number, y: number, z = 0) {
    const part = new T.Mesh(model.build(), cloth)
    part.position.set(x, y, z)
    part.castShadow = true
    part.receiveShadow = true
    parent.add(part)
    pieces.push(part)
    return part
  }

  // Quadril, cintura, peito e gola
  model.oval(pants, 0, 0, 0, 0.183, 0.12, 0.125)
  model.profile(shirt, [
    [0, 0, 0],
    [0.012, 0.185, 0.135],
    [0.055, 0.19, 0.14],
    [0.1, 0.181, 0.131],
    [0.19, slim ? 0.145 : 0.176, 0.117],
    [0.34, shoulder, 0.143, 0.016],
    [0.44, shoulder, 0.135],
    [0.49, shoulder * 0.9, 0.104],
    [0.525, 0.093, 0.083],
    [0.53, 0, 0],
  ])
  model.oval(skin, 0, 0.542, 0, 0.072, 0.095, 0.074)
  model.oval(shirt, 0, 0.513, 0, 0.101, 0.032, 0.098)
  if (!slim || id % 2 === 0) {
    for (const side of [-1, 1]) model.oval(white, side * 0.06, 0.48, 0.089, 0.042, 0.065, 0.016, side * 0.49)
    for (let j = 0; j < 3; j++) model.oval(white, 0, 0.448 - j * 0.044, 0.14 + j * 0.011, 0.009, 0.009, 0.008)
  }
  if (id === 9999) {
    model.box(ink, 0, 0.367, 0.153, 0.129, 0.053, 0.018, 0.008)
    model.box(white, 0, 0.367, 0.164, 0.088, 0.013, 0.005)
  }
  if (accessory === 'backpack') {
    model.box('#296460', 0, 0.28, -0.18, 0.32, 0.421, 0.18, 0.067)
    model.box('#43877e', 0, 0.2, -0.279, 0.26, 0.16, 0.058, 0.025)
    for (const sign of [-1, 1]) model.oval('#245551', sign * 0.133, 0.32, 0.057, 0.025, 0.19, 0.063)
  }
  const torso = joint(root, 0, 0.855)
  model.profile(skin, [
    [-0.146, 0, 0, 0.054],
    [-0.132, 0.059, 0.065, 0.044],
    [-0.085, 0.106, 0.105, 0.023],
    [-0.028, 0.128, 0.136, 0.01],
    [0.052, 0.13, 0.147],
    [0.119, 0.096, 0.106],
    [0.157, 0, 0],
  ])
  for (const sign of [-1, 1]) model.oval(skin, sign * 0.127, -0.012, 0, 0.021, 0.036, 0.025)
  model.oval(skin, 0, -0.035, 0.141, 0.018, 0.027, 0.014)
  if (hairStyle !== 'none') {
    model.oval(hair, 0, 0.078, -0.022, 0.146, 0.108, 0.16)
    model.oval(hair, 0, 0.015, -0.091, 0.137, 0.121, 0.089)
    model.oval(hair, -0.038, 0.105, 0.083, 0.122, 0.057, 0.081, 0.23)
    model.oval(hair, 0.085, 0.082, 0.065, 0.063, 0.057, 0.073, -0.55)
    for (const side of [-1, 1]) {
      model.oval(hair, side * 0.124, 0.043, -0.018, 0.022, 0.053, 0.094)
      if (hairStyle === 'long') {
        model.oval(hair, side * 0.121, -0.064, -0.075, 0.064, 0.215, 0.105, side * 0.17)
        model.oval(hair, side * 0.083, -0.088, -0.132, 0.087, 0.217, 0.079, side * 0.12)
      }
    }
  }
  if (hairStyle === 'cap') {
    model.oval(ink, 0, 0.107, 0, 0.164, 0.115, 0.177)
    model.oval(ink, 0, 0.079, 0.153, 0.144, 0.014, 0.107)
  } else if (hairStyle === 'beret') {
    model.oval('#ad473d', 0.022, 0.151, 0, 0.187, 0.087, 0.18, 0.22)
    model.oval('#ad473d', 0.022, 0.235, 0, 0.024, 0.025, 0.024)
  }
  const head = joint(torso, 0, 0.674)
  if (body === 'child') head.scale.setScalar(1.14)

  function limb(sign: number) {
    model.profile(pants, [
      [-0.451, 0, 0],
      [-0.421, 0.076, 0.081],
      [-0.381, 0.078, 0.085],
      [-0.24, 0.085, 0.091],
      [-0.102, 0.094, 0.111],
      [0, 0.09, 0.112],
      [0.062, 0, 0],
    ])
    const hip = joint(root, sign * 0.091, 0.855)
    model.profile(pants, [
      [-0.38, 0, 0],
      [-0.36, 0.072, 0.075],
      [-0.337, 0.075, 0.081],
      [-0.313, 0.067, 0.07],
      [-0.295, 0.072, 0.071],
      [-0.134, 0.08, 0.083, -0.009],
      [-0.02, 0.078, 0.082],
      [0.037, 0.072, 0.069],
      [0.069, 0, 0],
    ])
    const knee = joint(hip, 0, -0.398)
    model.box(white, 0, -0.072, 0.042, 0.155, 0.05, 0.27, 0.024)
    model.oval(ink, 0, -0.036, 0.043, 0.079, 0.065, 0.136)
    model.oval(ink, 0, 0.001, -0.019, 0.074, 0.065, 0.078)
    for (let i = 0; i < 3; i++) model.box(white, 0, 0.022 - i * 0.006, 0.059 + i * 0.022, 0.083, 0.009, 0.01)
    const ankle = joint(knee, 0, -0.36)

    model.oval(skin, 0, -0.222, 0, 0.059, 0.122, 0.063)
    model.profile(shirt, [
      [-0.221, 0, 0],
      [-0.218, 0.078, 0.08],
      [-0.196, 0.081, 0.082],
      [-0.186, 0.077, 0.08],
      [-0.05, 0.088, 0.093],
      [0.018, 0.079, 0.086],
      [0.061, 0.056, 0.063],
      [0.078, 0, 0],
    ])
    const arm = joint(torso, sign * shoulder, 0.427)
    model.profile(skin, [
      [-0.257, 0.038, 0.042],
      [-0.19, 0.041, 0.049],
      [-0.085, 0.056, 0.061],
      [-0.005, 0.058, 0.063],
      [0.047, 0, 0],
    ])
    model.oval(skin, 0, -0.291, 0, 0.045, 0.083, 0.055)
    model.oval(skin, -sign * 0.026, -0.282, 0.041, 0.023, 0.039, 0.026)
    if (sign === 1 && ['handbag', 'briefcase', 'tote'].includes(accessory)) {
      const c = accessory === 'briefcase' ? '#754937' : accessory === 'tote' ? '#edcf9b' : '#a64235'
      model.box(c, 0.031, -0.49, 0, 0.13, 0.235, 0.324, 0.032)
      model.add(new T.TorusGeometry(0.087, 0.012, 6, 16, Math.PI).rotateY(Math.PI / 2), c, 0.03, -0.38, 0)
    }
    const elbow = joint(arm, 0, -0.29)
    return { hip, knee, ankle, arm, elbow, sign }
  }
  const limbs = [limb(-1), limb(1)]
  model.box('#955cc5', 0, -0.22, 0, 0.15, 0.266, 0.282, 0.013)
  model.add(new T.TorusGeometry(0.089, 0.009, 6, 18, Math.PI).rotateY(Math.PI / 2), ink, 0, -0.09, 0)
  const bag = joint(limbs[0].elbow, -0.036, -0.299)
  return {
    root,
    torso,
    head,
    limbs,
    bag,
    dispose: () => {
      pieces.forEach((p) => p.geometry.dispose())
      cloth.dispose()
    },
  }
}

export function Character({ agent }: { agent: Agent }) {
  const rig = useMemo(() => skeleton(agent), [agent])
  useEffect(() => rig.dispose, [rig])
  useFrame(({ clock }, delta) => {
    const { anim, walkPhase: p, id, carrying } = agent
    const time = clock.elapsedTime + id
    const { torso, head, limbs, bag } = rig
    const walk = anim === 'walk'
    const browse = anim === 'browse'
    const pay = anim === 'pay'
    const umbrella = agent.umbrella && !insideStore(agent.x, agent.z)
    const sway = walk ? Math.sin(p) : 0
    const ease = (x: number, y: number) => T.MathUtils.damp(x, y, 14, delta)
    torso.rotation.y = ease(torso.rotation.y, 0.095 * sway)
    torso.rotation.x = ease(torso.rotation.x, browse ? 0.13 : pay ? 0.09 : 0.022 + 0.012 * Math.sin(time * 2))
    torso.rotation.z = ease(torso.rotation.z, walk ? 0.028 * sway : 0.016 * Math.sin(time))
    head.rotation.x = ease(
      head.rotation.x,
      browse ? 0.23 * Math.sin(time * 1.7) : pay ? 0.16 + 0.085 * Math.sin(time * 5) : 0.033 * Math.sin(time * 2),
    )
    head.rotation.y = ease(head.rotation.y, (walk ? 0.085 : 0.32) * Math.sin(time * 0.89))
    rig.root.position.y = ease(rig.root.position.y, walk ? -0.036 * sway * sway : 0)
    for (const { hip, knee, ankle, arm, elbow, sign } of limbs) {
      const bend = walk ? 0.062 + 0.64 * Math.max(0, sign * Math.cos(p)) : 0
      hip.rotation.x = ease(hip.rotation.x, -0.33 * sign * sway - bend * 0.54)
      knee.rotation.x = ease(knee.rotation.x, bend)
      ankle.rotation.x = -hip.rotation.x - knee.rotation.x * 0.7
      let upper = 0.12 + 0.31 * sign * sway,
        lower = -0.27 - Math.abs(sway) * 0.12
      if (sign === 1) {
        if (browse) {
          upper = -1.17 + 0.26 * Math.sin(time * 2)
          lower = -0.39 + 0.19 * Math.cos(time * 2)
        }
        if (pay) {
          upper = -0.55 + 0.12 * Math.cos(time * 5)
          lower = -0.87
        }
        if (umbrella) {
          upper = -0.22
          lower = -1.84
        }
      } else if (carrying) {
        upper = 0.09 - 0.1 * sway
        lower = -0.19
      } else if (pay) {
        upper = -0.36
        lower = -0.76 + 0.14 * Math.sin(time * 4)
      }
      arm.rotation.z = sign * 0.11
      arm.rotation.x = ease(arm.rotation.x, upper)
      elbow.rotation.x = ease(elbow.rotation.x, lower)
    }
    bag.visible = carrying
    bag.rotation.x = 0.1 + 0.18 * sway
    bag.rotation.z = 0.11
  })
  return <primitive object={rig.root} />
}
