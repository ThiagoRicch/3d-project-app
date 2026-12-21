import { KeyRound, MonitorSmartphone, ShieldCheck } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { ChangePasswordForm, SessionsList } from '../../shared/AccountSections'
import { TwoFactorPanel } from '../../shared/TwoFactorPanel'

export function SecurityPage() {
  const { user } = useAuth()
  const nav = useNavigate()
  return (
    <div className="preferences security">
      {!user?.twoFactorPending && <h1>Segurança da conta</h1>}
      <section className="pref-row">
        <header><h2><ShieldCheck /> Verificação em duas etapas</h2><p>Segurança adicional para o acesso ao painel.</p></header>
        <TwoFactorPanel onDone={() => nav('/admin/entrar')} />
      </section>
      {!user?.twoFactorPending && (
        <>
          <section className="pref-row">
            <header><h2><KeyRound /> Alterar senha</h2><p>Use pelo menos 10 caracteres. Ao alterar a senha, você precisará entrar novamente em todos os dispositivos.</p></header>
            <ChangePasswordForm />
          </section>
          <section className="pref-row">
            <header><h2><MonitorSmartphone /> Sessões ativas</h2><p>Encerre os acessos de dispositivos que você não reconhece.</p></header>
            <SessionsList />
          </section>
        </>
      )}
    </div>
  )
}
