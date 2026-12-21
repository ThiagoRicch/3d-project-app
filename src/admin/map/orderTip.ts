import { formatBRL } from '../../lib/format'
import { dataTip } from '../dataTip'

const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 })

export function orderTip(name: string, uf: string, orders: number, revenue: number, total: number, city: boolean) {
  const heading = name + ' · ' + uf
  if (!orders) return dataTip({ kind: 'omap', heading, lines: [{ label: 'Sem pedidos' }] })

  const count = orders.toLocaleString('pt-BR') + (orders === 1 ? ' pedido' : ' pedidos')
  const share = total > 0 ? orders / total : 0
  const part = share < .001 ? '< 0,1%' : percent.format(share)
  return dataTip({
    kind: 'omap',
    heading,
    value: formatBRL(revenue),
    lines: [
      { label: total > 0 ? count + ' · ' + part + ' ' + (city ? 'do estado (' + uf + ')' : 'do Brasil') : count },
      { label: 'Ticket médio', value: formatBRL(Math.round(revenue / orders)) },
    ],
  })
}
