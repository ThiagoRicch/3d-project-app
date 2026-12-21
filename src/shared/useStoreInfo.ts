import { useEffect, useSyncExternalStore } from 'react'
import { api } from '../api/client'
import type { StoreInfo } from '../api/types'

// Nome da loja, horário e regras de frete (públicos). É uma fonte única para todas as telas (loja virtual,
// painel, login, título da aba, letreiro 3D): quando a dona salva as configurações, `refresh()` atualiza
// todo mundo de uma vez. Também se atualiza sozinha quando a aba volta ao foco depois de um tempo.

const STALE_MS = 30_000

let info: StoreInfo | null = null
let pending: Promise<void> | null = null
let fetchedAt = 0
let watching = false
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((l) => l())
}

function watchFocus() {
  if (watching || typeof document === 'undefined') return
  watching = true
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - fetchedAt > STALE_MS) void storeInfoStore.refresh()
  })
}

export const storeInfoStore = {
  get: () => info,
  subscribe(l: () => void) {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  },
  /** Relê /api/store/info. Chamadas simultâneas dividem a mesma requisição. */
  refresh(): Promise<void> {
    pending ??= api<StoreInfo>('/api/store/info', { auth: false })
      .then((i) => {
        info = i
        fetchedAt = Date.now()
        emit()
      })
      .catch(() => undefined) // sem rede: mantém o que já tinha
      .finally(() => {
        pending = null
      })
    watchFocus()
    return pending
  },
  /** Só para testes. */
  reset() {
    info = null
    pending = null
    fetchedAt = 0
    emit()
  },
}

/** Depois de salvar as configurações: atualiza o nome/horário em todas as telas abertas. */
export const refreshStoreInfo = () => storeInfoStore.refresh()

export function useStoreInfo(): StoreInfo | null {
  useEffect(() => {
    if (!info && !pending) void storeInfoStore.refresh()
  }, [])
  return useSyncExternalStore(storeInfoStore.subscribe, storeInfoStore.get)
}
