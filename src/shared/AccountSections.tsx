import { useState, type FormEvent } from 'react'
import { api, errorMessage } from '../api/client'
import type { SessionRow } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { formatDateTime } from '../lib/format'
import { Notice, Spinner, useFetch } from './ui'

/** Trocar senha: encerra todas as sessões, então o usuário entra de novo. */
export function ChangePasswordForm() {
  const { logout } = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      await api('/api/auth/password', { method: 'POST', body: { currentPassword: current, newPassword: next } })
      setOk(true)
      setTimeout(() => void logout(), 2500)
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  if (ok) return <Notice kind="success">Senha alterada. Por segurança todas as sessões foram encerradas: entre de novo.</Notice>
  return (
    <form className="stack" onSubmit={submit}>
      {error && <Notice kind="error">{error}</Notice>}
      <label className="field">
        <span>Senha atual</span>
        <input type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </label>
      <label className="field">
        <span>Nova senha</span>
        <input type="password" required minLength={10} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
      </label>
      <button className="btn btn-primary">Alterar senha</button>
    </form>
  )
}

function deviceLabel(agent: string) {
  const browser = /Edg/.test(agent) ? 'Edge' : /OPR/.test(agent) ? 'Opera' : /Firefox|FxiOS/.test(agent) ? 'Firefox'
    : /Chrome|CriOS/.test(agent) ? 'Chrome' : /Safari/.test(agent) ? 'Safari' : ''
  const system = agent.match(/Android|iPhone|iPad|Windows|Mac OS|Linux/)?.[0]
  return [browser, system].filter(Boolean).join(' · ') || agent
}

/** Lista as sessões ativas (cada navegador/dispositivo logado) e permite encerrar. */
export function SessionsList() {
  const { data, loading, error, reload } = useFetch(() => api<SessionRow[]>('/api/auth/sessions'), [])
  const [busy, setBusy] = useState<string | null>(null)
  if (loading && !data) return <Spinner />
  return (
    <div className="stack">
      {error && <Notice kind="error">{error}</Notice>}
      {data?.map((s) => (
        <div key={s.id} className="session-row">
          <div>
            <strong>{s.current ? 'Este dispositivo' : 'Outro dispositivo'}</strong>
            <div className="muted small">
              {formatDateTime(s.createdAt)} · IP {s.ip ?? '—'}
            </div>
            <div className="muted small ellipsis" title={s.userAgent ?? undefined}>{deviceLabel(s.userAgent ?? '')}</div>
          </div>
          {!s.current && (
            <button
              className="btn btn-small"
              disabled={busy === s.id}
              onClick={async () => {
                setBusy(s.id)
                try {
                  await api(`/api/auth/sessions/${s.id}`, { method: 'DELETE' })
                  reload()
                } finally {
                  setBusy(null)
                }
              }}
            >
              Encerrar
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
