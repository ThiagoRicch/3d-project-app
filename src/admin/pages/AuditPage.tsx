import { useState } from 'react'
import { api } from '../../api/client'
import type { AuditRow, Page } from '../../api/types'
import { formatDateTime } from '../../lib/format'
import { Notice, Spinner, useFetch } from '../../shared/ui'

export function AuditPage() {
  const [page, setPage] = useState(0)
  const { data, error, loading } = useFetch(() => api<Page<AuditRow>>(`/api/admin/audit?page=${page}&size=30`), [page])
  return (
    <div className="stack-lg">
      <div>
        <h1>Trilha de auditoria</h1>
        <p className="muted">Registro permanente de logins, mudanças de senha, ações da dona e eventos de segurança. O banco impede alterar ou apagar estas linhas.</p>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {loading && !data && <Spinner />}
      {data && (
        <div className="card" style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th>Quando</th>
                <th>Quem</th>
                <th>Ação</th>
                <th>Alvo</th>
                <th>Detalhes</th>
                <th>IP</th>
                <th>Requisição</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((r) => (
                <tr key={r.id}>
                  <td>{formatDateTime(r.at)}</td>
                  <td>{r.actor ?? '—'}</td>
                  <td>
                    <code>{r.action}</code>
                  </td>
                  <td>{r.target ?? '—'}</td>
                  <td>{r.details ?? ''}</td>
                  <td>{r.ip ?? ''}</td>
                  <td>
                    <code>{r.requestId ?? ''}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="pager">
            <button className="btn" disabled={page <= 0} onClick={() => setPage(page - 1)}>
              ← Mais recentes
            </button>
            <span>
              Página {data.page + 1} de {Math.max(1, data.totalPages)} · {data.total} registros
            </span>
            <button className="btn" disabled={page + 1 >= data.totalPages} onClick={() => setPage(page + 1)}>
              Mais antigos →
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
