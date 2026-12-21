import { ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import QRCode from 'qrcode'
import { api, errorMessage } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { Notice } from './ui'

/** Ativa o 2FA (app autenticador). Usado na conta do cliente e na área de segurança do admin. */
export function TwoFactorPanel({ onDone }: { onDone?: () => void }) {
  const { user, logout } = useAuth()
  const [setup, setSetup] = useState<{ secret: string; otpauthUri: string; qr: string } | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  if (!user) return null

  if (done) {
    return <Notice kind="success">2FA ativado! Por segurança sua sessão foi encerrada: entre de novo informando o código do app.</Notice>
  }

  if (user.twoFactorEnabled) {
    return <Notice kind="success"><ShieldCheck size={18}/> Verificação em duas etapas (2FA) está ATIVA nesta conta.</Notice>
  }

  async function start() {
    setBusy(true)
    setError(null)
    try {
      const r = await api<{ secret: string; otpauthUri: string }>('/api/auth/2fa/setup', { method: 'POST' })
      const qr = await QRCode.toDataURL(r.otpauthUri, { margin: 1, width: 200 })
      setSetup({ ...r, qr })
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  async function confirm() {
    setBusy(true)
    setError(null)
    try {
      await api('/api/auth/2fa/confirm', { method: 'POST', body: { code } })
      setDone(true)
      setTimeout(() => {
        void logout().then(() => onDone?.())
      }, 2500)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      {user.twoFactorPending && (
        <Notice kind="warn">
          A área administrativa só abre depois que você ativar o 2FA. Leva um minuto: instale um app autenticador (Google
          Authenticator, Authy, 1Password…) e siga os passos.
        </Notice>
      )}
      {error && <Notice kind="error">{error}</Notice>}
      {!setup ? (
        <div>
          <p>Proteja a conta com um código que muda a cada 30 segundos, gerado no seu celular.</p>
          <button className="btn btn-primary" onClick={start} disabled={busy}>
            Ativar verificação em duas etapas
          </button>
        </div>
      ) : (
        <div className="stack">
          <ol className="steps">
            <li>Abra o app autenticador e escaneie o QR code (ou digite a chave).</li>
            <li>Digite abaixo o código de 6 dígitos que o app mostrar.</li>
          </ol>
          <div className="twofa-box">
            <img src={setup.qr} alt="QR code do 2FA" width={200} height={200} />
            <div>
              <p className="muted">Chave manual:</p>
              <code className="secret">{setup.secret}</code>
            </div>
          </div>
          <label className="field">
            <span>Código de 6 dígitos</span>
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="000000"
            />
          </label>
          <button className="btn btn-primary" onClick={confirm} disabled={busy || code.length !== 6}>
            Confirmar e ativar
          </button>
        </div>
      )}
    </div>
  )
}
