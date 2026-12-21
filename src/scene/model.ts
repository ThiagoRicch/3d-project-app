import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

type Ring = [height: number, width: number, depth: number, forward?: number]

/** Um único buffer com cores por vértice para todas as peças rígidas do conjunto. */
export class Model {
  private parts: T.BufferGeometry[] = []

  add(shape: T.BufferGeometry, color: string, x: number, y: number, z: number) {
    const geo = shape.index ? shape.toNonIndexed() : shape
    geo.translate(x, y, z)
    geo.deleteAttribute('uv')
    const tint = new T.Color(color)
    const colors = new Float32Array(geo.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i)
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    this.parts.push(geo)
  }
  box(c: string, x: number, y: number, z: number, w: number, h: number, d: number, r = 0) {
    this.add(r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d), c, x, y, z)
  }
  oval(c: string, x: number, y: number, z: number, w: number, h: number, d: number, tilt = 0) {
    this.add(new T.SphereGeometry(1, 12, 9).scale(w, h, d).rotateZ(tilt), c, x, y, z)
  }
  // Perfil elíptico, com raio e centro próprios em cada altura.
  profile(c: string, rings: Ring[]) {
    const positions: number[] = [],
      faces: number[] = []
    const count = 16
    rings.forEach(([y, w, d, z = 0], j) => {
      for (let i = 0; i < count; i++) {
        const a = (i * 2 * Math.PI) / count
        positions.push(w * Math.sin(a), y, d * Math.cos(a) + z)
        const k = j * count + i,
          n = j * count + ((i + 1) % count)
        if (j) faces.push(k - count, n - count, k, k, n - count, n)
      }
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setIndex(faces)
    g.computeVertexNormals()
    this.add(g, c, 0, 0, 0)
  }
  build() {
    const merged = mergeGeometries(this.parts)
    this.parts = []
    return merged
  }
}
