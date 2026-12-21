import { afterEach, describe, expect, it, vi } from 'vitest'
import worker, { buildTarget, parseApiOrigin, type Env } from './index'

const SECRET = 'segredo-de-teste-com-mais-de-32-caracteres'
const UUID = '0b8f1c52-5d2e-4a3b-9c1d-7e6f5a4b3c2d'

interface FakeObject {
  size: number
  httpEtag: string
  body?: ReadableStream<Uint8Array>
}

function makeEnv(objects: Record<string, FakeObject> = {}, overrides: Partial<Env> = {}) {
  const get = vi.fn(async (key: string, opts?: { onlyIf?: Headers }) => {
    const o = objects[key]
    if (!o) return null
    if (opts?.onlyIf?.get('if-none-match') === o.httpEtag) return { size: o.size, httpEtag: o.httpEtag }
    return o
  })
  const head = vi.fn(async (key: string) => objects[key] ?? null)
  const assets = vi.fn(async () => new Response('<html>spa</html>', { headers: { 'content-type': 'text/html' } }))
  const env = {
    API_ORIGIN: 'https://api.example.test',
    ORIGIN_SECRET: SECRET,
    PRODUCT_IMAGES: { get, head },
    ASSETS: { fetch: assets },
    ...overrides,
  } as unknown as Env
  return { env, get, head, assets }
}

function stubFetch(handler: (url: URL, init: RequestInit) => Response | Promise<Response>) {
  const fn = vi.fn(async (input: string | URL | Request, init?: RequestInit) => handler(new URL(String(input)), init ?? {}))
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => vi.unstubAllGlobals())

describe('API_ORIGIN', () => {
  it('aceita só https sem caminho nem credenciais', () => {
    expect(parseApiOrigin('https://api.example.test')?.href).toBe('https://api.example.test/')
    expect(parseApiOrigin('https://api.example.test/')?.origin).toBe('https://api.example.test')
    expect(parseApiOrigin('http://api.example.test')).toBeNull()
    expect(parseApiOrigin('https://u:p@api.example.test')).toBeNull()
    expect(parseApiOrigin('https://api.example.test/api')).toBeNull()
    expect(parseApiOrigin('https://api.example.test/?x=1')).toBeNull()
    expect(parseApiOrigin('')).toBeNull()
    // http só é aceito em máquina local e com a chave de teste ligada
    expect(parseApiOrigin('http://localhost:18080')).toBeNull()
    expect(parseApiOrigin('http://localhost:18080', true)?.origin).toBe('http://localhost:18080')
    expect(parseApiOrigin('http://127.0.0.1:8080', true)?.origin).toBe('http://127.0.0.1:8080')
    expect(parseApiOrigin('http://api.example.test', true)).toBeNull()
    expect(parseApiOrigin(undefined)).toBeNull()
  })

  it('monta o destino a partir da origem fixa: o host do cliente nunca entra', () => {
    const t = buildTarget(new URL('https://api.example.test'), new URL('https://site.test/api/catalog/products?size=1&q=a%20b'))
    expect(t.href).toBe('https://api.example.test/api/catalog/products?size=1&q=a%20b')
    // "//evil.test" no caminho continua sendo caminho no host da API
    const odd = buildTarget(new URL('https://api.example.test'), new URL('https://site.test/api//evil.test/x'))
    expect(odd.host).toBe('api.example.test')
  })
})

describe('/api/*', () => {
  it('encaminha método, corpo, cookies e Authorization, e troca os cabeçalhos internos', async () => {
    const f = stubFetch(() => new Response('{"ok":true}', { status: 201, headers: { 'content-type': 'application/json' } }))
    const { env } = makeEnv()
    const req = new Request('https://site.test/api/orders?x=1', {
      method: 'POST',
      body: '{"a":1}',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer abc',
        cookie: 'refresh_token=xyz',
        origin: 'https://site.test',
        'idempotency-key': 'k-1',
        'cf-connecting-ip': '198.51.100.7',
        // tentativas de forjar o que a API confia:
        'x-origin-auth': 'forjado',
        'x-client-ip': '6.6.6.6',
        'x-forwarded-for': '6.6.6.6',
        'x-real-ip': '6.6.6.6',
      },
    })
    const res = await worker.fetch(req, env)
    expect(res.status).toBe(201)

    const [url, init] = f.mock.calls[0] as [URL, RequestInit]
    expect(String(url)).toBe('https://api.example.test/api/orders?x=1')
    expect(init.method).toBe('POST')
    expect(init.redirect).toBe('manual')
    const h = new Headers(init.headers)
    expect(h.get('x-origin-auth')).toBe(SECRET)
    expect(h.get('x-client-ip')).toBe('198.51.100.7')
    expect(h.get('x-forwarded-for')).toBeNull()
    expect(h.get('x-real-ip')).toBeNull()
    expect(h.get('authorization')).toBe('Bearer abc')
    expect(h.get('cookie')).toBe('refresh_token=xyz')
    expect(h.get('origin')).toBe('https://site.test')
    expect(h.get('idempotency-key')).toBe('k-1')
    expect(h.get('content-type')).toBe('application/json')
  })

  it('sem cf-connecting-ip não inventa IP e ainda remove o forjado', async () => {
    const f = stubFetch(() => new Response('{}'))
    await worker.fetch(new Request('https://site.test/api/x', { headers: { 'x-client-ip': '6.6.6.6' } }), makeEnv().env)
    const h = new Headers((f.mock.calls[0][1] as RequestInit).headers)
    expect(h.get('x-client-ip')).toBeNull()
    expect(h.get('x-origin-auth')).toBe(SECRET)
  })

  it('preserva status de erro, corpo, todos os Set-Cookie e desliga o cache', async () => {
    const headers = new Headers({ 'content-type': 'application/json', 'cache-control': 'public, max-age=999' })
    headers.append('set-cookie', 'refresh_token=a; Path=/api/auth; HttpOnly; Secure; SameSite=Strict')
    headers.append('set-cookie', 'outro=b; Path=/api; HttpOnly')
    stubFetch(() => new Response('{"code":"CREDENCIAIS_INVALIDAS"}', { status: 401, headers }))
    const res = await worker.fetch(new Request('https://site.test/api/auth/login', { method: 'POST', body: '{}' }), makeEnv().env)
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ code: 'CREDENCIAIS_INVALIDAS' })
    expect(res.headers.getSetCookie()).toHaveLength(2)
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  it('não segue redirecionamentos e nunca expõe o segredo na resposta', async () => {
    stubFetch(
      () => new Response(null, { status: 302, headers: { location: 'https://outro.test/', 'x-origin-auth': SECRET } }),
    )
    const res = await worker.fetch(new Request('https://site.test/api/x'), makeEnv().env)
    expect(res.status).toBe(302)
    expect(res.headers.get('x-origin-auth')).toBeNull()
  })

  it('responde 502 em JSON quando a API está fora do ar (nunca o HTML do React)', async () => {
    stubFetch(() => {
      throw new TypeError('network')
    })
    const { env, assets } = makeEnv()
    const res = await worker.fetch(new Request('https://site.test/api/store/info'), env)
    expect(res.status).toBe(502)
    expect(res.headers.get('content-type')).toContain('application/json')
    expect((await res.json()).code).toBe('API_INDISPONIVEL')
    expect(assets).not.toHaveBeenCalled()
  })

  it('responde 503 se API_ORIGIN ou o segredo estiverem inválidos, sem chamar ninguém', async () => {
    const f = stubFetch(() => new Response('{}'))
    for (const bad of [{ API_ORIGIN: 'http://inseguro.test' }, { API_ORIGIN: '' }, { ORIGIN_SECRET: '' }]) {
      const res = await worker.fetch(new Request('https://site.test/api/x'), makeEnv({}, bad).env)
      expect(res.status).toBe(503)
    }
    expect(f).not.toHaveBeenCalled()
  })

  it('repassa o fluxo SSE aos poucos, sem esperar o fim', async () => {
    const enc = new TextEncoder()
    let closeUpstream: () => void = () => {}
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode('event: hello\ndata: {}\n\n'))
        closeUpstream = () => c.close()
      },
    })
    stubFetch(() => new Response(body, { headers: { 'content-type': 'text/event-stream' } }))
    const res = await worker.fetch(
      new Request('https://site.test/api/admin/events/stream', { headers: { authorization: 'Bearer t' } }),
      makeEnv().env,
    )
    expect(res.headers.get('content-type')).toContain('text/event-stream')
    expect(res.headers.get('cache-control')).toContain('no-transform')
    const reader = res.body!.getReader()
    const first = await reader.read() // chega antes de a origem encerrar
    expect(new TextDecoder().decode(first.value)).toContain('event: hello')
    closeUpstream()
    expect((await reader.read()).done).toBe(true)
  })
})

describe('/uploads/products/*', () => {
  const key = `products/${UUID}.png`

  it('entrega a foto com tipo correto e ETag', async () => {
    const body = new ReadableStream<Uint8Array>({ start: (c) => (c.enqueue(new Uint8Array([1, 2, 3])), c.close()) })
    const { env, get } = makeEnv({ [key]: { size: 3, httpEtag: '"abc"', body } })
    const res = await worker.fetch(new Request(`https://site.test/uploads/products/${UUID}.png`), env)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/png')
    expect(res.headers.get('etag')).toBe('"abc"')
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]))
    expect(get).toHaveBeenCalledWith(key, expect.anything())
  })

  it('responde 304 quando o ETag confere', async () => {
    const { env } = makeEnv({ [key]: { size: 3, httpEtag: '"abc"' } })
    const res = await worker.fetch(
      new Request(`https://site.test/uploads/products/${UUID}.png`, { headers: { 'if-none-match': '"abc"' } }),
      env,
    )
    expect(res.status).toBe(304)
  })

  it('HEAD devolve cabeçalhos sem corpo', async () => {
    const { env } = makeEnv({ [key]: { size: 3, httpEtag: '"abc"' } })
    const res = await worker.fetch(new Request(`https://site.test/uploads/products/${UUID}.png`, { method: 'HEAD' }), env)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-length')).toBe('3')
    expect(await res.text()).toBe('')
  })

  it('404 para objeto ausente', async () => {
    const res = await worker.fetch(new Request(`https://site.test/uploads/products/${UUID}.webp`), makeEnv().env)
    expect(res.status).toBe(404)
  })

  it('bloqueia listagem, caminhos fora do padrão e travessia', async () => {
    const { env, get, head } = makeEnv()
    for (const p of [
      '/uploads/',
      '/uploads/products/',
      '/uploads/products',
      '/uploads/products/../secret.png',
      '/uploads/products/%2e%2e/x.png',
      `/uploads/other/${UUID}.png`,
      `/uploads/products/${UUID}.gif`,
      `/uploads/products/${UUID}.png/extra`,
      '/uploads/products/qualquer-coisa.png',
    ]) {
      const res = await worker.fetch(new Request(`https://site.test${p}`), env)
      expect(res.status, p).toBe(404)
    }
    expect(get).not.toHaveBeenCalled()
    expect(head).not.toHaveBeenCalled()
  })

  it('não aceita escrita', async () => {
    const { env } = makeEnv()
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
      const res = await worker.fetch(
        new Request(`https://site.test/uploads/products/${UUID}.png`, { method, body: 'x' }),
        env,
      )
      expect(res.status, method).toBe(405)
      expect(res.headers.get('allow')).toBe('GET, HEAD')
    }
  })
})

describe('demais rotas', () => {
  it('vão para os arquivos estáticos', async () => {
    const { env, assets } = makeEnv()
    const res = await worker.fetch(new Request('https://site.test/produto/1'), env)
    expect(assets).toHaveBeenCalledOnce()
    expect(await res.text()).toContain('spa')
  })
})
