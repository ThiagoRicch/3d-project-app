import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { api, errorMessage } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { ChangePasswordForm, SessionsList } from '../../shared/AccountSections'
import { TwoFactorPanel } from '../../shared/TwoFactorPanel'
import { Notice, Spinner } from '../../shared/ui'

export function AccountPage() {
  const { user, loading, logout } = useAuth()
  const nav = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (loading) return <Spinner />
  if (!user) return <Navigate to="/entrar?next=/conta" replace />

  async function exportData() {
    try {
      const data = await api<unknown>('/api/me/export')
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = 'meus-dados.json'
      a.click()
      URL.revokeObjectURL(a.href)
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  async function deleteAccount() {
    setError(null)
    try {
      await api('/api/me', { method: 'DELETE', body: { password } })
      await logout().catch(() => undefined)
      nav('/', { replace: true })
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <div className="stack-lg">
      <h1>Minha conta</h1>
      <section className="card stack">
        <h2>Dados</h2>
        <p>
          <strong>{user.name}</strong>
          <br />
          {user.email}
        </p>
      </section>
      <section className="card stack">
        <h2>Verificação em duas etapas (2FA)</h2>
        <TwoFactorPanel />
      </section>
      <section className="card stack">
        <h2>Alterar senha</h2>
        <ChangePasswordForm />
      </section>
      <section className="card stack">
        <h2>Sessões ativas</h2>
        <SessionsList />
      </section>
      <section className="card stack">
        <h2>Privacidade (LGPD)</h2>
        {error && <Notice kind="error">{error}</Notice>}
        <div>
          <button className="btn" onClick={exportData}>
            Baixar meus dados
          </button>
        </div>
        {!confirmDelete ? (
          <div>
            <button className="btn btn-danger" onClick={() => setConfirmDelete(true)}>
              Excluir minha conta
            </button>
          </div>
        ) : (
          <div className="stack">
            <Notice kind="warn">
              Seus dados pessoais serão anonimizados e você será desconectado. Os pedidos já feitos são mantidos sem identificação pessoal, por obrigação fiscal. Esta ação não pode
              ser desfeita.
            </Notice>
            <label className="field">
              <span>Confirme sua senha</span>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </label>
            <div className="row">
              <button className="btn btn-danger" disabled={!password} onClick={deleteAccount}>
                Excluir definitivamente
              </button>
              <button className="btn" onClick={() => setConfirmDelete(false)}>
                Cancelar
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
