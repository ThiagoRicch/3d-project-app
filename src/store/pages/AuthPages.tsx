import { ThemeButton } from '../../shared/appearance'
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, Mail, LoaderCircle, User } from 'lucide-react'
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

function AccessPanel({ label, children }: { label: string; children: ReactNode }) {
  const storeName = useStoreInfo()?.name ?? ''
  const brand = splitBrand(storeName)
  return (
    <main className="login">
      <LoginIllustration />
      <ThemeButton />
      <section className="login-panel" aria-label={label}>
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
        {children}
      </section>
    </main>
  )
}

interface CredentialsProps {
  email: string
  password: string
  onEmail: (value: string) => void
  onPassword: (value: string) => void
  registering?: boolean
}

function Credentials({ email, password, onEmail, onPassword, registering = false }: CredentialsProps) {
  const recoveryOff = useStoreInfo()?.signupEnabled === false
  const [show, setShow] = useState(false)
  return (
    <>
      <label className="field">
        <span>E-mail</span>
        <span className="login-input">
          <Mail size={19} aria-hidden="true" />
          <input
            type="email"
            placeholder="seu@email.com"
            required
            autoComplete={registering ? 'email' : 'username'}
            value={email}
            onChange={(e) => onEmail(e.target.value)}
          />
        </span>
      </label>
      <div className="field">
        <div className="row row-between">
          <label htmlFor="password">Senha</label>
          {!registering && !recoveryOff && <Link to="/esqueci-senha">Esqueci minha senha</Link>}
        </div>
        <div className="login-input">
          <LockKeyhole size={19} aria-hidden="true" />
          <input
            id="password"
            placeholder={registering ? 'Crie uma senha' : 'Digite sua senha'}
            type={show ? 'text' : 'password'}
            required
            minLength={registering ? 10 : undefined}
            aria-describedby={registering ? 'password-hint' : undefined}
            autoComplete={registering ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => onPassword(e.target.value)}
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
        {registering && (
          <small id="password-hint">Use pelo menos 10 caracteres, com letras e números. Evite senhas comuns.</small>
        )}
      </div>
    </>
  )
}

function AccessButton({ busy, pending, children }: { busy: boolean; pending: string; children: ReactNode }) {
  return (
    <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
      {busy ? (
        <>
          <LoaderCircle className="login-wait" size={18} /> {pending}
        </>
      ) : (
        <>
          {children} <ArrowRight size={18} />
        </>
      )}
    </button>
  )
}

/** Login. Serve cliente (/entrar) e a dona da loja (/admin/entrar): o destino depende do papel. */
export function LoginPage({ admin = false }: { admin?: boolean }) {
  const { user, login, loading } = useAuth()
  const signupOff = useStoreInfo()?.signupEnabled === false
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
    <AccessPanel label="Acesso à conta">
      {loading ? (
        <Spinner label="Verificando sessão…" />
      ) : (
        <>
          <h1>{needTotp ? 'Verificação em duas etapas' : admin ? 'Entrar no painel' : 'Entrar na conta'}</h1>
          {needTotp && <p className="login-intro">Digite o código de seis dígitos do seu aplicativo autenticador.</p>}
          <form className="stack" onSubmit={submit}>
            {error && <Notice kind="error">{error}</Notice>}
            {!needTotp && (
              <Credentials email={email} password={password} onEmail={setEmail} onPassword={setPassword} />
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
            <AccessButton busy={busy} pending="Entrando…">
              {needTotp ? 'Confirmar código' : 'Entrar'}
            </AccessButton>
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
                {signupOff ? null : (
                  <>
                    Ainda não tem conta? <Link to="/cadastro">Criar conta</Link>
                  </>
                )}
              </span>
            )}
          </div>
        </>
      )}
    </AccessPanel>
  )
}

const SIGNUP_OFF = 'O cadastro de clientes ainda não está disponível nesta versão de demonstração.'

export function RegisterPage() {
  const signupOff = useStoreInfo()?.signupEnabled === false
  const [form, setForm] = useState({ name: '', email: '', password: '' })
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

  if (signupOff) {
    return (
      <AccessPanel label="Cadastro indisponível">
        <h1>Cadastro indisponível</h1>
        <div className="stack">
          <Notice kind="warn">{SIGNUP_OFF}</Notice>
          <Link to="/">
            <ArrowLeft size={15} /> Voltar à loja
          </Link>
        </div>
      </AccessPanel>
    )
  }

  if (done) {
    return (
      <AccessPanel label="Confirmação de cadastro">
        <h1>Confirme seu e-mail</h1>
        <div className="stack">
          <Notice kind="success">
            Enviamos um e-mail para <strong>{form.email.trim()}</strong> com o link para confirmar sua conta.
            O link vale por 24 horas.
          </Notice>
          <p className="muted small">
            No ambiente de desenvolvimento, o envio é simulado. O link aparece no terminal da API na linha “E-MAIL simulado”.
          </p>
          <Link className="btn btn-primary" to="/entrar">
            Ir para o login <ArrowRight size={18} />
          </Link>
        </div>
      </AccessPanel>
    )
  }

  return (
    <AccessPanel label="Cadastro">
      <h1>Criar conta</h1>
      <form className="stack register-form" onSubmit={submit}>
        {error && <Notice kind="error">{error}</Notice>}
        <label className="field">
          <span>Nome</span>
          <span className="login-input">
            <User size={19} aria-hidden="true" />
            <input
              placeholder="Seu nome"
              required
              maxLength={120}
              autoComplete="name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </span>
        </label>
        <Credentials
          registering
          email={form.email}
          password={form.password}
          onEmail={(email) => setForm({ ...form, email })}
          onPassword={(password) => setForm({ ...form, password })}
        />
        <AccessButton busy={busy} pending="Criando…">Criar conta</AccessButton>
      </form>
      <div className="login-footer">
        <span>Já tem conta? <Link to="/entrar">Entrar</Link></span>
      </div>
    </AccessPanel>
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
  const signupOff = useStoreInfo()?.signupEnabled === false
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
      {signupOff ? (
        <Notice kind="warn">A recuperação de senha por e-mail ainda não está disponível nesta versão de demonstração.</Notice>
      ) : done ? (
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
