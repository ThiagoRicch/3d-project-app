import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, authEvents, refreshSession, setAccessToken } from '../api/client'
import type { AuthResponse, UserView } from '../api/types'

interface AuthState {
  user: UserView | null
  /** true enquanto tentamos restaurar a sessão ao abrir o site */
  loading: boolean
  login: (email: string, password: string, totpCode?: string) => Promise<UserView>
  logout: () => Promise<void>
  /** recarrega os dados do usuário (ex.: depois de ativar o 2FA) */
  reload: () => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserView | null>(null)
  const [loading, setLoading] = useState(true)
  const timer = useRef<number | undefined>(undefined)

  const apply = useCallback((data: AuthResponse | null) => {
    window.clearTimeout(timer.current)
    if (!data) {
      setAccessToken(null)
      setUser(null)
      return
    }
    setAccessToken(data.accessToken)
    setUser(data.user)
    // renova um pouco antes de expirar para o painel em tempo real nunca ficar sem token
    timer.current = window.setTimeout(() => void refreshSession(), Math.max(10, data.expiresIn - 60) * 1000)
  }, [])

  useEffect(() => {
    let alive = true
    refreshSession().then((d) => {
      if (!alive) return
      apply(d)
      setLoading(false)
    })
    const onSession = (e: Event) => apply((e as CustomEvent<AuthResponse>).detail)
    const onLogout = () => apply(null)
    authEvents.addEventListener('session', onSession)
    authEvents.addEventListener('logout', onLogout)
    return () => {
      alive = false
      authEvents.removeEventListener('session', onSession)
      authEvents.removeEventListener('logout', onLogout)
      window.clearTimeout(timer.current)
    }
  }, [apply])

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      async login(email, password, totpCode) {
        const data = await api<AuthResponse>('/api/auth/login', {
          method: 'POST',
          auth: false,
          body: { email, password, totpCode: totpCode || undefined },
        })
        apply(data)
        return data.user
      },
      async logout() {
        try {
          await api('/api/auth/logout', { method: 'POST', auth: false })
        } finally {
          apply(null)
        }
      },
      async reload() {
        const d = await refreshSession()
        apply(d)
      },
    }),
    [user, loading, apply],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth fora do AuthProvider')
  return v
}
