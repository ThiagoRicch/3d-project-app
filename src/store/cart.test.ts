import { describe, expect, it } from 'vitest'
import { cartReducer, type CartLine } from './CartContext'
import type { Product } from '../api/types'
import { catalogPhoto } from '../shared/productPhotos'

const product = (over: Partial<Product> = {}): Product => ({
  id: 1,
  sku: 'X',
  name: 'Caderno',
  description: '',
  priceCents: 1000,
  stock: 5,
  categorySlug: 'cadernos',
  categoryName: 'Cadernos',
  section: 'notebooks',
  imageUrl: null,
  active: true,
  ...over,
})

describe('cartReducer', () => {
  it('soma quantidades do mesmo produto e respeita o estoque', () => {
    let s: CartLine[] = []
    s = cartReducer(s, { type: 'add', product: product(), quantity: 3 })
    s = cartReducer(s, { type: 'add', product: product(), quantity: 4 })
    expect(s).toHaveLength(1)
    expect(s[0].quantity).toBe(5)
  })
  it('remove a linha quando a quantidade chega a zero', () => {
    let s = cartReducer([], { type: 'add', product: product() })
    s = cartReducer(s, { type: 'set', productId: 1, quantity: 0 })
    expect(s).toEqual([])
  })
  it('mantém a foto pelo SKU e atualiza a foto enviada pela loja ao adicionar novamente', () => {
    const p = product({ sku: 'CAD-002', name: 'Caderno renomeado' })
    const lines = cartReducer([], { type: 'add', product: p })
    expect(catalogPhoto(lines[0])).toBe('/produtos/CAD-002.webp')
    const [line] = cartReducer(lines, { type: 'add', product: { ...p, imageUrl: '/uploads/caderno.webp' } })
    expect(line.imageUrl).toBe('/uploads/caderno.webp')
    expect(catalogPhoto(line)).toBe('/produtos/CAD-002.webp')
  })
  it('usa o nome apenas nas linhas antigas sem SKU', () => {
    const old = { name: 'Aquarela 24 pastilhas', imageUrl: null }
    expect(catalogPhoto(old)).toBe('/produtos/ART-002.webp')
    expect(catalogPhoto({ ...old, sku: 'OUTRO' })).toBeUndefined()
  })
})
