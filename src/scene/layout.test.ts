import { expect, it } from 'vitest'
import { CROWN, ROOF, SIDE_TREE_WIDTH_SCALE, TREES, WALK_X } from './layout'

it('mantém as copas a pelo menos 30 cm do beiral e fora do caminho dos pedestres', () => {
  for (const [x, z, scale, lateral] of TREES) {
    for (const part of CROWN) {
      // Caixa externa de cada volume, incluindo a rotação das árvores laterais.
      const sx = lateral ? SIDE_TREE_WIDTH_SCALE : scale
      const cx = x + sx * (lateral ? part.z : part.x)
      const cz = z + scale * (lateral ? -part.x : part.z)
      const dx = Math.abs(cx) - part.radius * sx - ROOF.width / 2
      const dz = Math.abs(cz - ROOF.centerZ) - part.radius * scale - ROOF.depth / 2
      expect(Math.max(dx, dz), 'árvore em ' + [x, z]).toBeGreaterThanOrEqual(0.3)
      if (lateral) expect(Math.abs(cx) + part.radius * sx).toBeLessThan(WALK_X - 0.3)
    }
  }
})
