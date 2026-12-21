import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react'
import type { Product } from '../api/types'

// O carrinho fica no navegador (localStorage). Só guarda "o que" e "quanto": o PREÇO que vale é sempre o
// do servidor no momento do pedido; aqui o preço é só para exibir.
export interface CartLine {
  productId: number
  sku?: string
  name: string
  priceCents: number
  imageUrl: string | null
  section: Product['section']
  quantity: number
  maxStock: number
}

type Action =
  | { type: 'add'; product: Product; quantity?: number }
  | { type: 'set'; productId: number; quantity: number }
  | { type: 'remove'; productId: number }
  | { type: 'clear' }

const KEY = 'papelaria.cart.v1'
const MAX_PER_ITEM = 50

export function cartReducer(state: CartLine[], action: Action): CartLine[] {
  switch (action.type) {
    case 'add': {
      const p = action.product
      const qty = action.quantity ?? 1
      const existing = state.find((l) => l.productId === p.id)
      const cap = Math.min(MAX_PER_ITEM, Math.max(1, p.stock))
      if (existing) {
        return state.map((l) =>
          l.productId === p.id
            ? { ...l, sku: p.sku, imageUrl: p.imageUrl, quantity: Math.min(cap, l.quantity + qty), priceCents: p.priceCents, maxStock: p.stock }
            : l,
        )
      }
      return [
        ...state,
        {
          productId: p.id,
          sku: p.sku,
          name: p.name,
          priceCents: p.priceCents,
          imageUrl: p.imageUrl,
          section: p.section,
          quantity: Math.min(cap, qty),
          maxStock: p.stock,
        },
      ]
    }
    case 'set':
      return state
        .map((l) => (l.productId === action.productId ? { ...l, quantity: Math.max(0, Math.min(MAX_PER_ITEM, l.maxStock, action.quantity)) } : l))
        .filter((l) => l.quantity > 0)
    case 'remove':
      return state.filter((l) => l.productId !== action.productId)
    case 'clear':
      return []
  }
}

function load(): CartLine[] {
  try {
    const raw = localStorage.getItem(KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

interface CartState {
  lines: CartLine[]
  count: number
  subtotalCents: number
  add: (p: Product, quantity?: number) => void
  setQuantity: (productId: number, quantity: number) => void
  remove: (productId: number) => void
  clear: () => void
}

const Ctx = createContext<CartState | null>(null)

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, dispatch] = useReducer(cartReducer, undefined, load)
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(lines))
  }, [lines])
  const value = useMemo<CartState>(
    () => ({
      lines,
      count: lines.reduce((n, l) => n + l.quantity, 0),
      subtotalCents: lines.reduce((n, l) => n + l.quantity * l.priceCents, 0),
      add: (product, quantity) => dispatch({ type: 'add', product, quantity }),
      setQuantity: (productId, quantity) => dispatch({ type: 'set', productId, quantity }),
      remove: (productId) => dispatch({ type: 'remove', productId }),
      clear: () => dispatch({ type: 'clear' }),
    }),
    [lines],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useCart() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useCart fora do CartProvider')
  return v
}
