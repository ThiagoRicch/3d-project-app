import './preferences.css'
import { ThemeButton, usePanel } from '../shared/appearance'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { Store, ShoppingBag, Tags, ChartColumn, Map as MapIcon, Settings2, ShieldCheck, ScrollText, ExternalLink, LogOut } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { api } from '../api/client'
import type { Today } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { DEFAULT_BRAND, splitBrand } from '../shared/brand'
import { Notice, Spinner } from '../shared/ui'
import { useStoreInfo } from '../shared/useStoreInfo'
import { AuditPage } from './pages/AuditPage'
import { OrdersAdminPage } from './pages/OrdersAdminPage'
import { ProductsAdminPage } from './pages/ProductsAdminPage'
import { SecurityPage } from './pages/SecurityPage'
import { SettingsPage } from './pages/SettingsPage'

// O 3D (Three.js) é o pedaço mais pesado: só carrega quando a dona abre a tela de gerenciamento.
const DashboardPage = lazy(() => import('./pages/DashboardPage').then(m => ({ default: m.DashboardPage })))
const ManagementPage = lazy(() => import('./pages/ManagementPage'))
// O Mapbox GL também só é baixado quando a dona abre o mapa.
const OrdersMapPage = lazy(() => import('./pages/OrdersMapPage'))

function usePendingOrders() {
  const [n, setN] = useState(0)
  useEffect(() => {
    let alive = true
    const load = () =>
      api<Today>('/api/admin/stats/today')
        .then((t) => alive && setN(t.ordersToPrepare))
        .catch(() => undefined)
    load()
    const t = setInterval(load, 30000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [])
  return n
}

export default function AdminApp() {
  const { user, loading, logout } = useAuth()

  if (loading) return <Spinner />
  if (!user) return <Navigate to="/admin/entrar" replace />
  if (user.role !== 'ADMIN') {
    return (
      <div className="auth-wrap">
        <div className="card auth-card stack">
          <h1>Acesso restrito</h1>
          <Notice kind="warn">Esta área é só para a dona da loja.</Notice>
          <Link className="btn btn-primary" to="/">
            Voltar para a loja
          </Link>
        </div>
      </div>
    )
  }
  return <AdminShell onLogout={() => void logout()} pending2fa={user.twoFactorPending} name={user.name} />
}

function AdminShell({ onLogout, pending2fa, name }: { onLogout: () => void; pending2fa: boolean; name: string }) {
  const toPrepare = usePendingOrders()
  const brand = useStoreInfo()?.name ?? DEFAULT_BRAND
  const { main, sub } = splitBrand(brand)
  const menu = usePanel('menu')
  const menuLabel = menu.open ? 'Fechar menu lateral' : 'Abrir menu lateral'
  const { pathname } = useLocation()

  if (pending2fa) {
    return (
      <div className="admin">
        <main className="admin-main" style={{ maxWidth: 640, margin: '0 auto' }}>
          <div className="row row-between">
            <h1>Proteja a conta da loja</h1>
            <ThemeButton />
          </div>
          <SecurityPage />
          <button className="btn" onClick={onLogout}>
            Sair
          </button>
        </main>
      </div>
    )
  }

  return (
    <div className="admin">
      <aside className={menu.open ? 'admin-side' : 'admin-side collapsed'}>
        <div className="admin-brand">
          <span title={brand}>
            <img src="/mark.svg" alt="" width="34" />
            <span className="brand-text" data-long={main.length > 9 || undefined}>
              <b>{main}</b>
              {sub && <small>{sub}</small>}
            </span>
          </span>
          <button
            type="button"
            className="icon-btn menu-toggle"
            aria-controls="admin-links"
            aria-expanded={menu.open}
            aria-label={menuLabel}
            title={menuLabel}
            onClick={menu.toggle}
          >
            {menu.open ? <PanelLeftClose size={19} /> : <PanelLeftOpen size={19} />}
          </button>
          {menu.mobile && <ThemeButton />}
        </div>
        <nav
          id="admin-links"
          aria-label="Painel"
          onClick={(e) => {
            if (menu.mobile && menu.open && e.target instanceof Element && e.target.closest('a')) menu.toggle()
          }}
          inert={menu.mobile && !menu.open}
        >
          <div className="nav-group">Operação</div>
          <NavLink to="/admin" end className="nav" title="Loja 3D" aria-label="Loja 3D">
            <Store /> <span className="nav-label">Loja 3D</span>
          </NavLink>
          <NavLink to="/admin/pedidos" className="nav" title="Pedidos" aria-label="Pedidos">
            <ShoppingBag /> <span className="nav-label">Pedidos</span>{' '}
            {toPrepare > 0 && <span className="badge-count">{toPrepare}</span>}
          </NavLink>
          <NavLink to="/admin/produtos" className="nav" title="Produtos" aria-label="Produtos">
            <Tags /> <span className="nav-label">Produtos</span>
          </NavLink>
          <NavLink to="/admin/dashboard" className="nav" title="Dashboard" aria-label="Dashboard">
            <ChartColumn /> <span className="nav-label">Dashboard</span>
          </NavLink>
          <NavLink to="/admin/mapa" className="nav" title="Mapa de pedidos" aria-label="Mapa de pedidos">
            <MapIcon /> <span className="nav-label">Mapa de pedidos</span>
          </NavLink>
          <div className="nav-group">Administração</div>
          <NavLink to="/admin/configuracoes" className="nav" title="Configurações" aria-label="Configurações">
            <Settings2 /> <span className="nav-label">Configurações</span>
          </NavLink>
          <NavLink to="/admin/seguranca" className="nav" title="Segurança" aria-label="Segurança">
            <ShieldCheck /> <span className="nav-label">Segurança</span>
          </NavLink>
          <NavLink to="/admin/auditoria" className="nav" title="Auditoria" aria-label="Auditoria">
            <ScrollText /> <span className="nav-label">Auditoria</span>
          </NavLink>
          <div className="spacer" />
          <Link className="nav" to="/" title="Loja virtual" aria-label="Loja virtual">
            <ExternalLink /> <span className="nav-label">Loja virtual</span>
          </Link>
          {!menu.mobile && <ThemeButton withLabel />}
          <div className="profile">
            <b>{name.slice(0, 1)}</b>
            <div>
              {name.split(' ')[0]}
              <small>Administrador</small>
            </div>
            <button title="Sair" aria-label="Sair" className="icon-btn" onClick={onLogout}>
              <LogOut size={18} />
            </button>
          </div>
        </nav>
      </aside>
      <Routes key={pathname}>
        <Route
          index
          element={
            <main className="admin-main flush">
              <Suspense fallback={<Spinner label="Montando a maquete 3D…" />}>
                <ManagementPage />
              </Suspense>
            </main>
          }
        />
        <Route
          path="pedidos"
          element={
            <Main>
              <OrdersAdminPage />
            </Main>
          }
        />
        <Route
          path="produtos"
          element={
            <Main>
              <ProductsAdminPage />
            </Main>
          }
        />
        <Route
          path="dashboard"
          element={
            <Main>
              <Suspense fallback={<Spinner />}><DashboardPage /></Suspense>
            </Main>
          }
        />
        <Route
          path="mapa"
          element={
            <Main>
              <Suspense fallback={<Spinner label="Abrindo o mapa…" />}>
                <OrdersMapPage />
              </Suspense>
            </Main>
          }
        />
        <Route
          path="configuracoes"
          element={
            <Main>
              <SettingsPage />
            </Main>
          }
        />
        <Route
          path="seguranca"
          element={
            <Main>
              <SecurityPage />
            </Main>
          }
        />
        <Route
          path="auditoria"
          element={
            <Main>
              <AuditPage />
            </Main>
          }
        />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </div>
  )
}

function Main({ children }: { children: React.ReactNode }) {
  return <main className="admin-main">{children}</main>
}
