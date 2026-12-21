import { ArrowUpRight, Clock, CreditCard, SearchX, ShieldCheck, Truck, X, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, errorMessage } from '../../api/client'
import type { Category, Page, Product, StoreInfo } from '../../api/types'
import { formatBRL } from '../../lib/format'
import { catalogPhoto } from '../../shared/productPhotos'
import { Notice, useFetch } from '../../shared/ui'
import { useStoreInfo } from '../../shared/useStoreInfo'
import { HeroCarousel, type HeroSlide } from '../HeroCarousel'
import { ProductRail } from '../ProductRail'
import { SECTION_PHOTO } from '../sections'
import { useCategories } from '../useCategories'

export { ProductCard } from '../ProductCard'
import { ProductCard } from '../ProductCard'

const PAGE_SIZE = 12

/** Destaques do carrossel: o primeiro é sempre a loja; os demais só existem se a categoria existir. */
function buildSlides(cats: Category[] | null): HeroSlide[] {
  const seeAll = { label: 'Ver categorias', to: '#categorias' }
  const slides: HeroSlide[] = [
    {
      id: 'loja',
      tone: 'aurora',
      eyebrow: 'Sua papelaria online',
      label: 'Novidades',
      title: 'Tudo para estudar, criar e trabalhar',
      cta: { label: 'Ver novidades', to: '/?ordem=new' },
      cta2: seeAll,
      image: '/destaques/novidades.webp',
    },
  ]
  const add = (section: Exclude<HeroSlide['tone'], 'aurora'>, title: string, image: string) => {
    const c = cats?.find((x) => x.section === section)
    if (c) slides.push({
      id: section, tone: section, eyebrow: c.name, label: c.name, title, image,
      cta: { label: `Ver ${c.name.toLowerCase()}`, to: `/?categoria=${c.slug}` },
      cta2: seeAll,
    })
  }
  add('notebooks', 'Páginas para todas as ideias', '/destaques/cadernos.webp')
  add('art', 'Cores para tirar a ideia do papel', '/destaques/arte.webp')
  add('bags', 'Tudo organizado na sua rotina', '/destaques/mochilas.webp')
  return slides
}

/** Cartão ao lado das miniaturas do destaque. */
function ShippingCard({ info }: { info: StoreInfo | null }) {
  const free = info && info.freeShippingThresholdCents > 0
  return (
    <div className="hc-aside">
      <span className="hc-aside-ic" aria-hidden="true">
        <Truck size={46} strokeWidth={1.5} />
      </span>
      <div>
        <span className="hc-aside-eyebrow">{free ? 'Frete grátis' : 'Entrega'}</span>
        <strong>{free ? `Em compras a partir de ${formatBRL(info.freeShippingThresholdCents)}` : 'Veja o valor do frete no carrinho'}</strong>
        <Link to="/carrinho" className="hc-aside-link">
          Pix ou cartão no checkout <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </div>
    </div>
  )
}

function Benefits({ info }: { info: StoreInfo | null }) {
  const free = info && info.freeShippingThresholdCents > 0
  const items: { icon: LucideIcon; title: string; text: string }[] = [
    {
      icon: Truck,
      title: free ? 'Frete grátis' : 'Entrega para sua região',
      text: free ? `Em compras a partir de ${formatBRL(info.freeShippingThresholdCents)}` : 'Veja o valor no carrinho',
    },
    { icon: CreditCard, title: 'Pix ou cartão', text: 'Pagamento rápido no checkout' },
    { icon: Clock, title: `Aberta das ${info?.openHour ?? 8}h às ${info?.closeHour ?? 20}h`, text: 'Horário de Brasília' },
    { icon: ShieldCheck, title: 'Dados protegidos', text: 'Tratados conforme a LGPD' },
  ]
  return (
    <ul className="sf-benefits" aria-label="Vantagens da loja">
      {items.map(({ icon: Icon, title, text }) => (
        <li key={title} className="sf-benefit">
          <span className="sf-benefit-ic">
            <Icon size={21} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <span>
            <strong>{title}</strong>
            <span>{text}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

function CategoryTiles({ cats }: { cats: Category[] }) {
  return (
    <section id="categorias" className="sf-anchor" aria-label="Compre por categoria">
      <div className="sf-head">
        <div>
          <h2>Compre por categoria</h2>
          <p className="muted">Encontre mais rápido o que você precisa.</p>
        </div>
      </div>
      <div className="sf-cats">
        {cats.map((c) => (
          <Link key={c.id} to={`/?categoria=${c.slug}`} className="sf-cat-tile">
            <img className="sf-cat-photo" src={SECTION_PHOTO[c.section]} alt="" loading="lazy" />
            {c.name}
          </Link>
        ))}
      </div>
    </section>
  )
}

function SkeletonGrid({ count = PAGE_SIZE }: { count?: number }) {
  return (
    <div className="sf-grid" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card sf-skel">
          <div className="sf-skel-img" />
          <div className="sf-skel-line" style={{ width: '38%' }} />
          <div className="sf-skel-line" style={{ width: '86%' }} />
          <div className="sf-skel-line" style={{ width: '54%' }} />
        </div>
      ))}
    </div>
  )
}

export function HomePage() {
  const [params] = useSearchParams()
  const info = useStoreInfo()
  const cats = useCategories()
  const category = cats.data?.find((c) => c.slug === params.get('categoria'))
  const browsing =
    !params.get('q') && !params.get('categoria') && (params.get('ordem') ?? 'name') === 'name' && Number(params.get('pagina')) === 0
  // Mantém a faixa pronta para não deslocar o catálogo ao limpar o filtro.
  const news = useFetch(
    () => api<Page<Product>>('/api/catalog/products?q=&category=&sort=new&page=0&size=10', { auth: false }),
    [],
  )
  const tiles = cats.data && cats.data.length > 0 && <CategoryTiles cats={cats.data} />

  return (
    <>
      <HeroCarousel slides={buildSlides(cats.data)} section={category?.section} aside={<ShippingCard info={info} />} />
      <div className={`sf-wrap stack-xl is-showcase ${browsing ? '' : 'is-filtered'}`}>
        {browsing && tiles}
        {browsing && news.data && news.data.items.length > 0 && (
          <ProductRail title="Novidades" subtitle="Chegaram há pouco na loja." to="/?ordem=new" items={news.data.items} />
        )}
        <Catalog currentCategory={category} />
        {!browsing && tiles}
        <Benefits info={info} />
      </div>
    </>
  )
}

/** Mantém os cartões anteriores durante a saída e descarta consultas ultrapassadas. */
function useCatalogPage(url: string) {
  const grid = useRef<HTMLDivElement>(null)
  const [result, setResult] = useState<{ url: string; data?: Page<Product>; error?: string }>()

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    // A saída acontece junto com a consulta. Sem animações, não há espera extra.
    const leaving = Promise.allSettled(grid.current?.getAnimations().map((animation) => animation.finished) ?? [])
    async function load() {
      try {
        const data = await api<Page<Product>>(url, { auth: false, signal })
        if (signal.aborted) return
        for (const item of data.items.slice(0, 4)) {
          const src = item.imageUrl || catalogPhoto(item)
          if (src) new Image().src = src
        }
        await leaving
        if (!signal.aborted) setResult({ url, data })
      } catch (error) {
        if (!signal.aborted) setResult({ url, error: errorMessage(error) })
      }
    }
    void load()
    return () => controller.abort()
  }, [url])

  const loading = result?.url !== url
  return { ...result, grid, loading }
}

function Catalog({ currentCategory }: { currentCategory?: Category }) {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const category = params.get('categoria') ?? ''
  const sort = params.get('ordem') ?? 'name'
  const page = Number(params.get('pagina') ?? 0)
  const query = new URLSearchParams({ q, category, sort, page: String(page), size: String(PAGE_SIZE) })
  const prods = useCatalogPage(`/api/catalog/products?${query}`)
  const title = q ? `Resultados para “${q}”` : currentCategory ? currentCategory.name : sort === 'new' ? 'Novidades' : 'Todos os produtos'
  const total = prods.data?.total

  function set(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'pagina') next.delete('pagina')
    setParams(next, { state: { catalog: true } })
  }

  return (
    <section id="produtos" className="sf-anchor sf-results" aria-labelledby="catalog-title" aria-busy={prods.loading}>
      <div className="sf-toolbar">
        <div>
          <h2 key={title} id="catalog-title" className="sf-title">
            {title}
          </h2>
          <p className="muted sf-count" aria-live="polite">
            {!prods.loading && prods.data ? `${total} ${total === 1 ? 'produto' : 'produtos'}` : '\u00a0'}
          </p>
        </div>
        <div className="sf-tools">
          {(q || category) && (
            <ul className="sf-pills" aria-label="Filtros ativos">
              {q && (
                <li>
                  <button type="button" className="sf-pill" onClick={() => set('q', '')} aria-label={`Remover busca por ${q}`}>
                    “{q}” <X size={14} aria-hidden="true" />
                  </button>
                </li>
              )}
              {category && (
                <li>
                  <button
                    type="button"
                    className="sf-pill"
                    onClick={() => set('categoria', '')}
                    aria-label={`Remover filtro ${currentCategory?.name ?? category}`}
                  >
                    {currentCategory?.name ?? category} <X size={14} aria-hidden="true" />
                  </button>
                </li>
              )}
            </ul>
          )}
          <label className="sf-sort">
            <span>Ordenar</span>
            <select value={sort} onChange={(e) => set('ordem', e.target.value)}>
              <option value="name">Nome</option>
              <option value="price_asc">Menor preço</option>
              <option value="price_desc">Maior preço</option>
              <option value="new">Novidades</option>
            </select>
          </label>
        </div>
      </div>

      {!prods.loading && prods.error && <Notice kind="error">{prods.error}</Notice>}
      {prods.loading && !prods.data?.items.length && <SkeletonGrid />}
      {!prods.loading && prods.data && prods.data.items.length === 0 && (
        <div className="sf-empty card">
          <SearchX size={38} strokeWidth={1.5} aria-hidden="true" />
          <h3>Nenhum produto encontrado</h3>
          <p className="muted">Tente outra palavra ou veja todos os produtos da loja.</p>
          <Link to="/" className="btn btn-primary">
            Ver todos os produtos
          </Link>
        </div>
      )}
      {prods.data && prods.data.items.length > 0 && (
        <div key={prods.url} ref={prods.grid} className="sf-grid" inert={prods.loading}>
          {prods.data.items.map((p) => (
            <ProductCard key={p.id} p={p} />
          ))}
        </div>
      )}

      {prods.data && prods.data.totalPages > 1 && (
        <nav className="sf-pager" aria-label="Paginação" inert={prods.loading}>
          <button className="btn" disabled={page <= 0} onClick={() => set('pagina', String(page - 1))}>
            ← Anterior
          </button>
          <span>
            Página {prods.data.page + 1} de {prods.data.totalPages}
          </span>
          <button className="btn" disabled={page + 1 >= prods.data.totalPages} onClick={() => set('pagina', String(page + 1))}>
            Próxima →
          </button>
        </nav>
      )}
    </section>
  )
}
