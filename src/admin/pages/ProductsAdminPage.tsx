import { useStoreInfo } from '../../shared/useStoreInfo'
import { useState, type FormEvent } from 'react'
import { api, errorMessage } from '../../api/client'
import type { Category, Page, Product } from '../../api/types'
import { formatBRL } from '../../lib/format'
import { Modal, Notice, ProductArt, Spinner, useFetch } from '../../shared/ui'

interface FormState {
  sku: string
  name: string
  description: string
  price: string
  stock: string
  categoryId: string
  active: boolean
}

const empty: FormState = { sku: '', name: '', description: '', price: '', stock: '0', categoryId: '', active: true }

export function ProductsAdminPage() {
  const info = useStoreInfo()
  const [q, setQ] = useState('')
  const [page, setPage] = useState(0)
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const list = useFetch(() => api<Page<Product>>(`/api/admin/products?q=${encodeURIComponent(q)}&page=${page}&size=15`), [q, page])
  const cats = useFetch(() => api<Category[]>('/api/catalog/categories', { auth: false }), [])

  return (
    <div className="stack-lg">
      <div className="row row-between">
        <h1>Produtos e estoque</h1>
        <button className="btn btn-primary" onClick={() => setEditing('new')}>
          + Novo produto
        </button>
      </div>
      <label className="field" style={{ maxWidth: 380 }}>
        <span>Buscar por nome ou SKU</span>
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setPage(0)
          }}
          placeholder="Ex.: caderno, CAN-001"
        />
      </label>
      {list.error && <Notice kind="error">{list.error}</Notice>}
      {list.loading && !list.data && <Spinner />}
      {list.data && (
        <section className="card" style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th></th>
                <th>SKU</th>
                <th>Produto</th>
                <th>Categoria</th>
                <th className="num">Preço</th>
                <th className="num">Estoque</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((p) => (
                <tr key={p.id} className="clickable" onClick={() => setEditing(p)}>
                  <td style={{ width: 128 }}>
                    <ProductArt product={p} size="list" />
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <code>{p.sku}</code>
                  </td>
                  <td>{p.name}</td>
                  <td>{p.categoryName}</td>
                  <td className="num">{formatBRL(p.priceCents)}</td>
                  <td className="num">
                    {p.stock <= 0 ? <span className="tag tag-out">0</span> : p.stock <= (info?.lowStockThreshold ?? 5) ? <span className="tag tag-low">{p.stock}</span> : p.stock}
                  </td>
                  <td>{p.active ? 'Ativo' : 'Oculto'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="pager">
            <button className="btn" disabled={page <= 0} onClick={() => setPage(page - 1)}>
              ←
            </button>
            <span>
              Página {list.data.page + 1} de {Math.max(1, list.data.totalPages)} · {list.data.total} produtos
            </span>
            <button className="btn" disabled={page + 1 >= list.data.totalPages} onClick={() => setPage(page + 1)}>
              →
            </button>
          </div>
        </section>
      )}
      {editing && cats.data && (
        <ProductModal
          product={editing === 'new' ? null : editing}
          categories={cats.data}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            list.reload()
          }}
        />
      )}
    </div>
  )
}

function ProductModal({ product, categories, onClose, onSaved }: { product: Product | null; categories: Category[]; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<FormState>(
    product
      ? {
          sku: product.sku,
          name: product.name,
          description: product.description,
          price: (product.priceCents / 100).toFixed(2).replace('.', ','),
          stock: String(product.stock),
          categoryId: String(categories.find((c) => c.slug === product.categorySlug)?.id ?? ''),
          active: product.active,
        }
      : { ...empty, categoryId: String(categories[0]?.id ?? '') },
  )
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [delta, setDelta] = useState('')
  const [current, setCurrent] = useState(product)

  const set = (k: keyof FormState) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const priceCents = Math.round(Number(form.price.replace(',', '.')) * 100)
    if (!Number.isFinite(priceCents) || priceCents < 0) {
      setError('Preço inválido.')
      return
    }
    setBusy(true)
    try {
      const body = {
        sku: form.sku.trim(),
        name: form.name.trim(),
        description: form.description,
        priceCents,
        stock: Number(form.stock),
        categoryId: Number(form.categoryId),
        active: form.active,
      }
      if (product) await api(`/api/admin/products/${product.id}`, { method: 'PUT', body })
      else await api('/api/admin/products', { method: 'POST', body })
      onSaved()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function adjust() {
    if (!current) return
    setError(null)
    try {
      const updated = await api<Product>(`/api/admin/products/${current.id}/stock`, {
        method: 'POST',
        body: { delta: Number(delta), reason: Number(delta) > 0 ? 'Reposição' : 'Ajuste de inventário' },
      })
      setCurrent(updated)
      setForm((f) => ({ ...f, stock: String(updated.stock) }))
      setDelta('')
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  async function upload(file: File | undefined) {
    if (!file || !current) return
    setError(null)
    const data = new FormData()
    data.append('file', file)
    try {
      setCurrent(await api<Product>(`/api/admin/products/${current.id}/image`, { method: 'POST', raw: data }))
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <Modal title={product ? `Editar: ${product.name}` : 'Novo produto'} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        {error && <Notice kind="error">{error}</Notice>}
        <div className="form-grid">
          <label className="field">
            <span>SKU</span>
            <input required value={form.sku} onChange={set('sku')} maxLength={40} />
          </label>
          <label className="field">
            <span>Categoria</span>
            <select value={form.categoryId} onChange={set('categoryId')}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field span2">
            <span>Nome</span>
            <input required value={form.name} onChange={set('name')} maxLength={160} />
          </label>
          <label className="field span2">
            <span>Descrição</span>
            <textarea rows={3} value={form.description} onChange={set('description')} maxLength={4000} />
          </label>
          <label className="field">
            <span>Preço (R$)</span>
            <input required inputMode="decimal" value={form.price} onChange={set('price')} placeholder="19,90" />
          </label>
          <label className="field">
            <span>Estoque {product ? '(use o ajuste abaixo)' : 'inicial'}</span>
            <input type="number" min={0} required value={form.stock} onChange={set('stock')} disabled={!!product} />
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
          <span>Visível na loja virtual</span>
        </label>
        <div className="row">
          <button className="btn btn-primary" disabled={busy}>
            Salvar
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Fechar
          </button>
        </div>
      </form>
      {current && (
        <div className="stack" style={{ marginTop: '1.2rem' }}>
          <hr />
          <h3>Ajustar estoque (estoque atual: {current.stock})</h3>
          <div className="row">
            <input type="number" value={delta} onChange={(e) => setDelta(e.target.value)} placeholder="+10 ou -2" style={{ width: 130 }} />
            <button className="btn" disabled={!delta || Number(delta) === 0} onClick={adjust}>
              Aplicar ajuste
            </button>
          </div>
          <h3>Foto do produto</h3>
          <div className="row">
            <ProductArt product={current} size="thumb" />
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => upload(e.target.files?.[0])} />
          </div>
          <p className="muted small">PNG, JPEG ou WEBP de até 2 MB. O tipo é conferido pelo conteúdo do arquivo.</p>
        </div>
      )}
    </Modal>
  )
}
