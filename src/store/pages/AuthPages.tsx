import { ThemeButton } from '../../shared/appearance'
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, Mail, LoaderCircle } from 'lucide-react'
import { LoginIllustration } from './LoginIllustration'
import { splitBrand } from '../../shared/brand'
import { useStoreInfo } from '../../shared/useStoreInfo'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { api, ApiError, errorMessage } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { Notice, Spinner } from '../../shared/ui'

function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="auth-wrap">
      <div className="card auth-card stack">
        <h1>{title}</h1>
        {children}
      </div>
    </div>
  )
}

/** Login. Serve cliente (/entrar) e a dona da loja (/admin/entrar): o destino depende do papel. */
export function LoginPage({ admin = false }: { admin?: boolean }) {
  const info = useStoreInfo()
  const storeName = info?.name ?? ''
  const brand = splitBrand(storeName)
  const [show, setShow] = useState(false)
  const { user, login, loading } = useAuth()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [totp, setTotp] = useState('')
  const [needTotp, setNeedTotp] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!loading && user)
    return <Navigate to={user.role === 'ADMIN' ? '/admin' : next && next.startsWith('/') ? next : '/'} replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const u = await login(email.trim(), password, needTotp ? totp : undefined)
      nav(u.role === 'ADMIN' ? '/admin' : next && next.startsWith('/') ? next : '/', { replace: true })
    } catch (err) {
      if (err instanceof ApiError && err.code === 'TOTP_NECESSARIO') {
        setShow(false)
        setNeedTotp(true)
        setError(null)
      } else {
        setError(errorMessage(err))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login">
      <LoginIllustration />
      <ThemeButton />
      <section className="login-panel" aria-label="Acesso à conta">
        <Link className="login-brand" to="/" aria-label={storeName}>
          <img src="/mark.svg" width="60" height="55" alt="" />
          {brand.sub ? (
            <span>
              {brand.main}
              <small>{brand.sub}</small>
            </span>
          ) : (
            <span>{brand.main}</span>
          )}
        </Link>
        {loading ? (
          <Spinner label="Verificando sessão…" />
        ) : (
          <>
            <h1>{needTotp ? 'Verificação em duas etapas' : admin ? 'Entrar no painel' : 'Entrar na conta'}</h1>
            {needTotp && <p className="login-intro">Digite o código de seis dígitos do seu aplicativo autenticador.</p>}
            <form className="stack" onSubmit={submit}>
              {error && <Notice kind="error">{error}</Notice>}
              {!needTotp && (
                <>
                  <label className="field">
                    <span>E-mail</span>
                    <span className="login-input">
                      <Mail size={19} aria-hidden="true" />
                      <input
                        type="email"
                        placeholder="seu@email.com"
                        required
                        autoComplete="username"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </span>
                  </label>
                  <div className="field">
                    <div className="row row-between">
                      <label htmlFor="password">Senha</label>
                      <Link to="/esqueci-senha">Esqueci minha senha</Link>
                    </div>
                    <div className="login-input">
                      <LockKeyhole size={19} aria-hidden="true" />
                      <input
                        id="password"
                        placeholder="Digite sua senha"
                        type={show ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <button
                        className="icon-btn"
                        type="button"
                        aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
                        onClick={() => setShow(!show)}
                      >
                        {show ? <EyeOff size={19} /> : <Eye size={19} />}
                      </button>
                    </div>
                  </div>
                </>
              )}
              {needTotp && (
                <label className="field">
                  <span>Código do autenticador</span>
                  <input
                    autoFocus
                    required
                    minLength={6}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={totp}
                    onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))}
                    placeholder="000000"
                  />
                </label>
              )}
              <button className="btn btn-primary btn-block" disabled={busy}>
                {busy ? (
                  <>
                    <LoaderCircle className="login-wait" size={18} /> Entrando…
                  </>
                ) : (
                  <>
                    {needTotp ? 'Confirmar código' : 'Entrar'} <ArrowRight size={18} />
                  </>
                )}
              </button>
            </form>
            <div className="login-footer">
              {needTotp ? (
                <button
                  className="link-btn"
                  disabled={busy}
                  onClick={() => {
                    setNeedTotp(false)
                    setTotp('')
                    setError(null)
                  }}
                >
                  <ArrowLeft size={15} /> Usar outra conta
                </button>
              ) : admin ? (
                <Link to="/">
                  <ArrowLeft size={15} /> Voltar à loja
                </Link>
              ) : (
                <span>
                  Ainda não tem conta? <Link to="/cadastro">Criar conta</Link>
                </span>
              )}
            </div>
          </>
        )}
      </section>
    </main>
  )
}

export function RegisterPage() {
  const [form, setForm] = useState({ name: '', email: '', password: '', acceptTerms: false })
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api('/api/auth/register', { method: 'POST', auth: false, body: { ...form, email: form.email.trim() } })
      setDone(true)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    return (
      <AuthCard title="Confirme seu e-mail">
        <Notice kind="success">
          Enviamos um e-mail para <strong>{form.email}</strong> com o link para confirmar sua conta. O link vale por 24
          horas.
        </Notice>
        <p className="muted small">
          Ambiente de desenvolvimento: nenhum e-mail sai de verdade. O link aparece no terminal da API (linha “E-MAIL
          simulado”).
        </p>
        <Link className="btn btn-primary" to="/entrar">
          Ir para o login
        </Link>
      </AuthCard>
    )
  }
  return (
    <AuthCard title="Criar conta">
      <form className="stack" onSubmit={submit}>
        {error && <Notice kind="error">{error}</Notice>}
        <label className="field">
          <span>Nome</span>
          <input
            required
            maxLength={120}
            autoComplete="name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </label>
        <label className="field">
          <span>E-mail</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </label>
        <label className="field">
          <span>Senha</span>
          <input
            type="password"
            required
            minLength={10}
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
          <small className="muted">Mínimo de 10 caracteres, misturando letras e números. Evite senhas comuns.</small>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={form.acceptTerms}
            onChange={(e) => setForm({ ...form, acceptTerms: e.target.checked })}
            required
          />
          <span>
            Li e aceito o tratamento dos meus dados para fins de compra e entrega, conforme a LGPD. Posso exportar ou excluir
            minha conta a qualquer momento.
          </span>
        </label>
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Criando…' : 'Criar conta'}
        </button>
      </form>
      <p className="muted">
        Já tem conta? <Link to="/entrar">Entrar</Link>
      </p>
    </AuthCard>
  )
}

export function VerifyEmailPage() {
  const [params] = useSearchParams()
  const token = params.get('token')
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!token) {
      setState('error')
      setMessage('Link incompleto.')
      return
    }
    let alive = true
    api<{ message: string }>('/api/auth/verify-email', { method: 'POST', auth: false, body: { token } })
      .then((r) => alive && (setState('ok'), setMessage(r.message)))
      .catch((e) => alive && (setState('error'), setMessage(errorMessage(e))))
    return () => {
      alive = false
    }
  }, [token])

  return (
    <AuthCard title="Confirmação de e-mail">
      {state === 'loading' && <Spinner label="Confirmando…" />}
      {state === 'ok' && <Notice kind="success">{message}</Notice>}
      {state === 'error' && <Notice kind="error">{message}</Notice>}
      <Link className="btn btn-primary" to="/entrar">
        Ir para o login
      </Link>
    </AuthCard>
  )
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      await api('/api/auth/forgot-password', { method: 'POST', auth: false, body: { email: email.trim() } })
      setDone(true)
    } catch (err) {
      setError(errorMessage(err))
    }
  }
  return (
    <AuthCard title="Esqueci minha senha">
      {done ? (
        <Notice kind="success">
          Se esse e-mail estiver cadastrado, enviaremos as instruções para criar uma nova senha. O link vale por 30 minutos.
        </Notice>
      ) : (
        <form className="stack" onSubmit={submit}>
          {error && <Notice kind="error">{error}</Notice>}
          <label className="field">
            <span>E-mail da conta</span>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button className="btn btn-primary btn-block">Enviar instruções</button>
        </form>
      )}
      <Link to="/entrar">← Voltar ao login</Link>
    </AuthCard>
  )
}

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      await api('/api/auth/reset-password', { method: 'POST', auth: false, body: { token, newPassword: password } })
      setDone(true)
    } catch (err) {
      setError(errorMessage(err))
    }
  }
  return (
    <AuthCard title="Criar nova senha">
      {done ? (
        <>
          <Notice kind="success">Senha alterada! Todas as sessões antigas foram encerradas.</Notice>
          <Link className="btn btn-primary" to="/entrar">
            Entrar
          </Link>
        </>
      ) : (
        <form className="stack" onSubmit={submit}>
          {error && <Notice kind="error">{error}</Notice>}
          <label className="field">
            <span>Nova senha</span>
            <input
              type="password"
              required
              minLength={10}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <small className="muted">Mínimo de 10 caracteres, misturando letras e números.</small>
          </label>
          <button className="btn btn-primary btn-block">Salvar nova senha</button>
        </form>
      )}
    </AuthCard>
  )
}
