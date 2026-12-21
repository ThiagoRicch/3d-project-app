import '@fontsource-variable/fraunces/index.css'
import { LogOut, Menu, Package, Search, ShoppingBag, User, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { ThemeButton } from '../shared/appearance'
import { useStoreInfo } from '../shared/useStoreInfo'
import { useCart } from './CartContext'
import { useCategories } from './useCategories'
import './store.css'
import './hero.css'

export function StoreLayout() {
  const { user, logout } = useAuth()
  const info = useStoreInfo()
  const cart = useCart()
  const cats = useCategories()
  const nav = useNavigate()
  const { pathname, key, state } = useLocation()
  const navigation = useNavigationType()
  const [params] = useSearchParams()
  const [q, setQ] = useState(() => params.get('q') ?? '')
  const [panel, setPanel] = useState<'menu' | 'search' | null>(null)
  const searchOpen = panel === 'search'
  const menuOpen = panel === 'menu'
  const searchInput = useRef<HTMLInputElement>(null)
  const topNav = useRef<HTMLElement>(null)
  const name = info?.name ?? 'Papelaria'

  // Item ativo do menu de categorias (só vale na vitrine).
  const onHome = pathname === '/'
  const activeCat = onHome ? (params.get('categoria') ?? '') : null
  const onNews = onHome && !activeCat && !params.get('q') && params.get('ordem') === 'new'
  const [scrolled, setScrolled] = useState(() => window.scrollY > 8)

  // O traço acompanha a largura e a posição reais do link, inclusive ao mudar a fonte.
  useLayoutEffect(() => {
    const menu = topNav.current
    const active = menu?.querySelector<HTMLElement>('a[aria-current="page"]')
    if (!menu || !active) return
    const align = () => {
      if (!active.offsetWidth) return
      menu.style.setProperty('--nav-x', `${active.offsetLeft}px`)
      menu.style.setProperty('--nav-width', `${active.offsetWidth}px`)
    }
    align()
    const observer = new ResizeObserver(align)
    observer.observe(menu)
    menu.querySelectorAll('a').forEach((link) => observer.observe(link))
    return () => observer.disconnect()
  }, [activeCat, onNews, cats.data])

  useEffect(() => {
    function update() {
      setScrolled(window.scrollY > 8)
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  // Os filtros mudam a lista na própria vitrine. Voltar e avançar preservam a rolagem.
  useLayoutEffect(() => {
    if (navigation === 'POP') return
    const results = onHome && (params.size || state?.catalog) && document.getElementById('produtos')
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const behavior = reduce || !onHome ? 'auto' : 'smooth'
    if (results) {
      // Evita reposicionar a vitrine quando a primeira linha já está à vista.
      const top = results.getBoundingClientRect().top
      if (top < 84 || top > parseFloat(getComputedStyle(results).scrollMarginTop) + 2) {
        results.scrollIntoView({ behavior })
      }
    } else {
      window.scrollTo({ top: 0, behavior })
    }
  }, [key, navigation, onHome, params, state])

  useEffect(() => {
    setPanel(null)
    setQ(params.get('q') ?? '')
  }, [key, params])

  useEffect(() => {
    if (searchOpen) searchInput.current?.focus()
  }, [searchOpen])

  useEffect(() => {
    if (!panel) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPanel(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [panel])

  function search(e: FormEvent) {
    e.preventDefault()
    nav(q.trim() ? `/?q=${encodeURIComponent(q.trim())}` : '/')
  }

  async function signOut() {
    await logout()
    setPanel(null)
    nav('/')
  }

  const cartLink = (
    <NavLink to="/carrinho" className="cart-link" title="Carrinho" aria-label={`Carrinho com ${cart.count} item(ns)`}>
      <ShoppingBag size={21} />
      {cart.count > 0 && (
        <span className="cart-count" key={cart.count}>
          {cart.count}
        </span>
      )}
    </NavLink>
  )

  const categoryLinks = (
    <>
      {cats.data?.map((c) => (
        <Link key={c.id} to={`/?categoria=${c.slug}`} aria-current={activeCat === c.slug ? 'page' : undefined}>
          {c.name}
        </Link>
      ))}
      <Link to="/?ordem=new" aria-current={onNews ? 'page' : undefined}>Novidades</Link>
    </>
  )

  return (
    <div className="store">
      <header className={`store-header ${onHome ? 'is-overlay' : ''} ${scrolled || !onHome ? 'is-solid' : ''}`}>
        <div className="store-header-inner">
          <Link to="/" className="brand">
            <img src="/mark.svg" alt="" width="36" />
            <span>{name}</span>
          </Link>
          <nav ref={topNav} className="sf-topnav" aria-label="Categorias">
            {categoryLinks}
          </nav>
          <div className="sf-actions">
            {!user && info?.signupEnabled !== false && (
              <NavLink to="/cadastro" className="sf-outline-pill">
                Criar conta
              </NavLink>
            )}
            {user?.role === 'ADMIN' && (
              <NavLink to="/admin" className="sf-outline-pill sf-wide-only">
                Painel da loja
              </NavLink>
            )}
            <button type="button" className="sf-ic" title={searchOpen ? 'Fechar busca' : 'Buscar produtos'} aria-label="Buscar produtos" aria-expanded={searchOpen} onClick={() => setPanel(searchOpen ? null : 'search')}>
              {searchOpen ? <X size={20} /> : <Search size={20} />}
            </button>
            {cartLink}
            {user?.role === 'CUSTOMER' && (
              <NavLink to="/pedidos" className="sf-ic sf-wide-only" aria-label="Meus pedidos" title="Meus pedidos">
                <Package size={20} />
              </NavLink>
            )}
            <NavLink to={user ? '/conta' : '/entrar'} className="sf-ic" aria-label={user ? 'Minha conta' : 'Entrar'} title={user ? `Olá, ${user.name.split(' ')[0]}` : 'Entrar'}>
              <User size={20} />
            </NavLink>
            <ThemeButton />
            <button type="button" className="sf-ic sf-menu-btn" aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'} aria-expanded={menuOpen} onClick={() => setPanel(menuOpen ? null : 'menu')}>
              {menuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
            {user && (
              <button type="button" className="sf-ic sf-wide-only sf-logout" aria-label="Sair" title="Sair" onClick={signOut}>
                <LogOut size={20} />
              </button>
            )}
          </div>
        </div>

        {searchOpen && (
          <form className="search sf-search-pop" onSubmit={search} role="search">
            <input
              ref={searchInput}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar cadernos, canetas, mochilas…"
              aria-label="Buscar produtos"
            />
            <button type="submit" aria-label="Buscar">
              <Search size={18} />
            </button>
          </form>
        )}

        {menuOpen && (
          <nav className="sf-drawer" aria-label="Menu">
            <Link to="/">Início</Link>
            {categoryLinks}
            <hr />
            {user ? (
              <>
                {user.role === 'CUSTOMER' && <Link to="/pedidos">Meus pedidos</Link>}
                {user.role === 'ADMIN' && <Link to="/admin">Painel da loja</Link>}
                <Link to="/conta">Olá, {user.name.split(' ')[0]}</Link>
              </>
            ) : (
              <>
                <Link to="/entrar">Entrar</Link>
                {info?.signupEnabled !== false && <Link to="/cadastro">Criar conta</Link>}
              </>
            )}
            <ThemeButton withLabel />
            {user && (
              <>
                <hr />
                <button type="button" onClick={signOut}>
                  <LogOut size={18} /> Sair
                </button>
              </>
            )}
          </nav>
        )}
      </header>

      <main className={`store-main ${onHome ? 'is-home' : ''}`} key={pathname}>
        <Outlet />
      </main>

      <footer className="store-footer">
        <div className="sf-foot-inner">
          <div className="sf-foot-brand">
            <Link to="/" className="brand">
              <img src="/mark.svg" alt="" width="32" />
              <span>{name}</span>
            </Link>
            {info?.preparationNotice && <p className="muted">{info.preparationNotice}</p>}
          </div>
          <div>
            <h4>Loja</h4>
            <ul>
              <li>
                <Link to="/">Início</Link>
              </li>
              <li>
                <Link to="/?ordem=new">Novidades</Link>
              </li>
              <li>
                <Link to="/carrinho">Carrinho</Link>
              </li>
              <li>
                <Link to={user ? '/pedidos' : '/entrar'}>Meus pedidos</Link>
              </li>
            </ul>
          </div>
          <div>
            <h4>Atendimento</h4>
            <ul>
              <li>
                Aberta das {info?.openHour ?? 8}h às {info?.closeHour ?? 20}h
              </li>
              <li>Horário de Brasília</li>
              <li>Pagamento por Pix ou cartão</li>
            </ul>
          </div>
          <div>
            <h4>Privacidade</h4>
            <p className="muted">
              Seus dados são tratados conforme a LGPD. Você pode exportar ou excluir sua conta em <Link to="/conta">Minha conta</Link>.
            </p>
          </div>
        </div>
        <div className="sf-foot-bottom">
          © {new Date().getFullYear()} {name}
        </div>
      </footer>
    </div>
  )
}
