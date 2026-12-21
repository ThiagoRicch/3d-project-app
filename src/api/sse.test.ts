import { describe, expect, it } from 'vitest'
import { createSseParser } from './sse'

describe('createSseParser', () => {
  it('junta eventos que chegam em pedaços e ignora comentários', () => {
    const got: [string, string][] = []
    const parse = createSseParser((n, d) => got.push([n, d]))
    parse('event: counter_sale\ndata: {"id":')
    parse('1}\n\n:ping\n\nevent: visitor\r\ndata: {"a":2}\r\n\r\n')
    expect(got).toEqual([
      ['counter_sale', '{"id":1}'],
      ['visitor', '{"a":2}'],
    ])
  })
})
