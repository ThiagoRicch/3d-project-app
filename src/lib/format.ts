const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function formatBRL(cents: number): string {
  return brl.format(cents / 100)
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

export function formatDate(iso: string): string {
  return new Date(iso + (iso.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

export const STATUS_LABEL: Record<string, string> = {
  PENDING_PAYMENT: 'Aguardando pagamento',
  PAID: 'Pago — aguardando preparo',
  PREPARED: 'Preparado',
  SHIPPED: 'Postado',
  DELIVERED: 'Entregue',
  CANCELLED: 'Cancelado',
}

export const SECTION_LABEL: Record<string, string> = {
  notebooks: 'Cadernos',
  pens: 'Canetas e lápis',
  art: 'Arte e pintura',
  office: 'Escritório',
  bags: 'Mochilas e estojos',
}


export function onlyDigits(s: string) {
  return s.replace(/\D/g, '')
}

export function maskCep(s: string) {
  const d = onlyDigits(s).slice(0, 8)
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d
}
