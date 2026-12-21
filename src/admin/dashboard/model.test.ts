import { describe, expect, it } from 'vitest'
import { dataset, demo, type Analysis } from './model'

const report: Analysis = {
  first: '2026-12-19',
  last: '2026-12-20',
  sales: [
    {date:'2026-12-20', hour: 10, online: true, method: 'PIX', count: 2, cents: 4800},
    {date:'2026-12-20', hour: 11, online: false, method: 'CARD', count: 1, cents: 2100},
  ],
  products: [
    {id:1,sku:'A',name:'Azul',category:'Papel',units:3,cents:3000,priceCents:1000},
    {id:2,sku:'B',name:'Verde',category:'Papel',units:0,cents:0,priceCents:900},
    {id:3,sku:'C',name:'Caneta',category:'Escrita',units:2,cents:3900,priceCents:1950},
  ],
}
const metric = (key: string) => dataset(report, {key,itemLimit:3})

describe('Análises do dashboard', () => {
  it('inclui produtos sem giro apenas entre os menos vendidos', () => {
    expect(metric('least').labels).toEqual(['Verde','Caneta','Azul'])
    expect(metric('best').labels).toEqual(['Azul','Caneta'])
    expect(metric('earnings').labels[0]).toBe('Caneta')
    expect(metric('categories').series[0].values).toEqual([3,2])
    expect(metric('category_value').series[0].values).toEqual([3900,3000])
  })
  it('preserva dias vazios e calcula o ticket usando o número de vendas', () => {
    expect(metric('volume').series[0].values).toEqual([0,3])
    expect(metric('ticket').series[0].values).toEqual([0,2300])
    expect(metric('weekday').series[0].values).toEqual([0,0,0,0,0,0,3])
    expect(metric('methods').series[0].values).toEqual([4800,2100])
    expect(metric('revenue').series.map(s => s.values)).toEqual([[0,2100],[0,4800]])
    expect(metric('hourly').series[1].values[10]).toBe(2)
    expect(metric('hourly_revenue').series[1].values[10]).toBe(4800)
  })
  it('mantém exemplos reproduzíveis sem alterar as vendas da loja', () => {
    const before = structuredClone(report)
    const example = demo(report)
    expect(report).toEqual(before)
    expect(example.sales.filter(s => s.date === report.last)).toEqual(demo({...report,first:report.last}).sales)
    expect(example.sales.reduce((n,s) => n + s.cents,0)).toBe(example.products.reduce((n,p) => n+p.cents,0))
  })
})
