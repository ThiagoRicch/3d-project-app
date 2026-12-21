import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../api/client', () => ({ api: vi.fn() }))
import { api } from '../api/client'
import { DEFAULT_BRAND, documentTitle, splitBrand } from './brand'
import { storeInfoStore } from './useStoreInfo'

const info = (name: string) => ({ name, openHour: 8, closeHour: 20, open: true, freeShippingThresholdCents: 15000, regions: [] })

describe('logotipo e título', () => {
  it('"Papelaria X" vira duas linhas, qualquer outro nome fica inteiro', () => {
    expect(splitBrand('Papelaria Paixão')).toEqual({ main: 'Paixão', sub: 'Papelaria' })
    expect(splitBrand('  papelaria   Boa Vista ')).toEqual({ main: 'Boa Vista', sub: 'papelaria' })
    expect(splitBrand('Papelaria')).toEqual({ main: 'Papelaria', sub: null })
    expect(splitBrand('Casa do Caderno')).toEqual({ main: 'Casa do Caderno', sub: null })
  })

  it('título da aba é só o nome da loja (sem sufixo), com um padrão neutro quando ainda não há nome', () => {
    expect(documentTitle('Papelaria Paixão')).toBe('Papelaria Paixão')
    expect(documentTitle('  Papelaria Paixão  ')).toBe('Papelaria Paixão')
    expect(documentTitle(null)).toBe(DEFAULT_BRAND)
    expect(documentTitle('   ')).toBe(DEFAULT_BRAND)
  })
})

describe('nome da loja compartilhado', () => {
  beforeEach(() => {
    vi.mocked(api).mockReset()
    storeInfoStore.reset()
  })

  it('depois de salvar, refresh() troca o nome para todos os assinantes, sem recarregar a página', async () => {
    vi.mocked(api).mockResolvedValueOnce(info('Papelaria Aurora') as never)
    await storeInfoStore.refresh()
    const seen: (string | undefined)[] = []
    const off = storeInfoStore.subscribe(() => seen.push(storeInfoStore.get()?.name))
    expect(storeInfoStore.get()?.name).toBe('Papelaria Aurora')

    vi.mocked(api).mockResolvedValueOnce(info('Papelaria Paixão') as never) // a dona salvou outro nome
    await storeInfoStore.refresh()
    expect(storeInfoStore.get()?.name).toBe('Papelaria Paixão')
    expect(seen).toEqual(['Papelaria Paixão'])
    off()
  })

  it('pedidos simultâneos dividem uma só requisição', async () => {
    vi.mocked(api).mockResolvedValue(info('Papelaria Paixão') as never)
    await Promise.all([storeInfoStore.refresh(), storeInfoStore.refresh(), storeInfoStore.refresh()])
    expect(api).toHaveBeenCalledTimes(1)
  })

  it('sem rede, mantém o último nome conhecido em vez de apagar', async () => {
    vi.mocked(api).mockResolvedValueOnce(info('Papelaria Paixão') as never)
    await storeInfoStore.refresh()
    vi.mocked(api).mockRejectedValueOnce(new Error('offline'))
    await storeInfoStore.refresh()
    expect(storeInfoStore.get()?.name).toBe('Papelaria Paixão')
  })
})
