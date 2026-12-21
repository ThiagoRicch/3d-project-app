import { api } from '../api/client'
import type { Category } from '../api/types'
import { useFetch } from '../shared/ui'

// As categorias aparecem no menu, na vitrine e nos destaques: uma única requisição (guardada por 60 s)
// atende todos os componentes em vez de uma por componente.
const TTL_MS = 60_000
let cached: { at: number; promise: Promise<Category[]> } | null = null

function load(): Promise<Category[]> {
  if (!cached || Date.now() - cached.at > TTL_MS) {
    const entry = {
      at: Date.now(),
      promise: api<Category[]>('/api/catalog/categories', { auth: false }).catch((e) => {
        if (cached === entry) cached = null
        throw e
      }),
    }
    cached = entry
  }
  return cached.promise
}

export function useCategories() {
  return useFetch(load, [])
}
