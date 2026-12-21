import type { AuthResponse } from './types'

/** Erro vindo da API (mensagem já em português, pronta para mostrar ao usuário). */
export class ApiError extends Error {
  status: number
  code: string
  fields: { field: string; message: string }[]
  requestId?: string

  constructor(status: number, code: string, message: string, fields: { field: string; message: string }[] = [], requestId?: string) {
    super(message)
    this.status = status
    this.code = code
    this.fields = fields
    this.requestId = requestId
  }
}

// O access token fica SÓ em memória (nunca em localStorage): um script malicioso não consegue roubá-lo
// do armazenamento. O refresh token vive num cookie HttpOnly que o JavaScript não enxerga.
let accessToken: string | null = null
let refreshing: Promise<AuthResponse | null> | null = null

export const authEvents = new EventTarget()

export function setAccessToken(token: string | null) {
  accessToken = token
}

export function getAccessToken() {
  return accessToken
}

/** Renova a sessão usando o cookie. Várias chamadas simultâneas compartilham UMA só requisição. */
export function refreshSession(): Promise<AuthResponse | null> {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        let res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' })
        if (res.status === 401) {
          // outra aba renovou no mesmo instante: o cookie novo já existe, é só tentar de novo
          const body = await res.clone().json().catch(() => null)
          if (body?.code === 'REFRESH_CONCORRENTE') {
            await new Promise((r) => setTimeout(r, 300))
            res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' })
          }
        }
        if (!res.ok) {
          accessToken = null
          return null
        }
        const data = (await res.json()) as AuthResponse
        accessToken = data.accessToken
        authEvents.dispatchEvent(new CustomEvent('session', { detail: data }))
        return data
      } catch {
        return null
      } finally {
        setTimeout(() => {
          refreshing = null
        }, 0)
      }
    })()
  }
  return refreshing
}

interface Options {
  method?: string
  body?: unknown
  auth?: boolean
  headers?: Record<string, string>
  signal?: AbortSignal
  /** corpo já pronto (ex.: FormData) */
  raw?: BodyInit
}

export async function api<T = void>(path: string, opts: Options = {}): Promise<T> {
  const { method = 'GET', body, auth = true, headers = {}, signal, raw } = opts
  const doFetch = () =>
    fetch(path, {
      method,
      credentials: 'same-origin',
      signal,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(auth && accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...headers,
      },
      body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
    })

  let res = await doFetch()
  if (res.status === 401 && auth && accessToken) {
    const renewed = await refreshSession()
    if (renewed) {
      res = await doFetch()
    } else {
      authEvents.dispatchEvent(new Event('logout'))
    }
  }
  if (res.status === 204) return undefined as T
  const text = await res.text()
  const json = text ? safeJson(text) : null
  if (!res.ok) {
    throw new ApiError(
      res.status,
      json?.code ?? 'ERRO',
      json?.message ?? 'Não foi possível concluir a operação. Tente novamente.',
      json?.errors ?? [],
      json?.requestId,
    )
  }
  return json as T
}

function safeJson(text: string) {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.fields.length) return e.fields.map((f) => f.message).join(' ')
    return e.message
  }
  return 'Sem conexão com o servidor. Verifique se a API está rodando.'
}
