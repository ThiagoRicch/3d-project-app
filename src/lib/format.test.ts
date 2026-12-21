import { describe, expect, it } from 'vitest'
import { formatBRL, maskCep } from './format'

describe('format', () => {
  it('formata dinheiro em reais a partir de centavos', () => {
    expect(formatBRL(1990).replace(/\s/g, ' ')).toBe('R$ 19,90')
    expect(formatBRL(0).replace(/\s/g, ' ')).toBe('R$ 0,00')
  })
  it('aplica máscara de CEP', () => {
    expect(maskCep('01310100')).toBe('01310-100')
    expect(maskCep('01310')).toBe('01310')
    expect(maskCep('abc01310-1009999')).toBe('01310-100')
  })
})
