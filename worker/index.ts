/**
 * Porta de entrada do navegador na homologação (Cloudflare Workers + arquivos estáticos).
 *
 *   /api/*              -> encaminha para a API (API_ORIGIN, fixo), com a credencial interna ORIGIN_SECRET
 *   /uploads/products/* -> lê a foto do bucket PRIVADO do R2 (somente GET/HEAD)
 *   demais rotas        -> arquivos de dist/ (o Cloudflare serve antes de chegar aqui; ASSETS é só a rede de segurança)
 *
 * Nada aqui guarda dados ou regra de negócio: autenticação, estoque e pedidos continuam na API.
 */

export interface Env {
  /** Origem HTTPS da API, sem caminho (ex.: https://servico.onrender.com). */
  API_ORIGIN: string
  /** Segredo compartilhado com a API. Configure como secret do Worker, nunca no código. */
  ORIGIN_SECRET: string
  PRODUCT_IMAGES: R2Bucket
  ASSETS: Fetcher
  /**
   * Somente para testes locais (`.dev.vars`, que não vai para o Git): com "true", API_ORIGIN pode ser
   * http://localhost, http://127.0.0.1 ou http://[::1]. Nunca configurar no ambiente publicado.
   */
  ALLOW_LOCAL_HTTP?: string
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

const SECRET_HEADER = 'x-origin-auth'
const IP_HEADER = 'x-client-ip'

/** Cabeçalhos que o cliente não pode escolher: a API confia neles quando vêm do Worker. */
const STRIPPED_REQUEST_HEADERS = [
  SECRET_HEADER,
  IP_HEADER,
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-forwarded-port',
  'x-real-ip',
  'forwarded',
  'true-client-ip',
  'cf-connecting-ip',
  'cf-connecting-ipv6',
  'cf-ipcountry',
  'cf-ray',
  'cf-visitor',
  'cf-worker',
  'cf-ew-via',
  'cdn-loop',
  'host',
]

const PHOTO_KEY = /^\/uploads\/products\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp))$/
const PHOTO_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }

function json(status: number, code: string, message: string, extra?: HeadersInit): Response {
  return new Response(JSON.stringify({ status, code, message, timestamp: new Date().toISOString() }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
  })
}

/** Valida API_ORIGIN: só https (http local apenas em teste), sem usuário/senha, sem caminho. Devolve a origem canônica ou null. */
export function parseApiOrigin(raw: string | undefined, allowLocalHttp = false): URL | null {
  if (!raw) return null
  try {
    const u = new URL(raw)
    const bare = u.pathname === '/' && !u.search && !u.hash
    const localHttp = allowLocalHttp && u.protocol === 'http:' && LOCAL_HOSTS.has(u.hostname)
    if ((u.protocol !== 'https:' && !localHttp) || u.username || u.password || !bare) return null
    return new URL(u.origin)
  } catch {
    return null
  }
}

/** Monta a URL de destino a partir da origem validada, atribuindo só caminho e consulta. */
export function buildTarget(origin: URL, incoming: URL): URL {
  const target = new URL(origin.origin)
  target.pathname = incoming.pathname
  target.search = incoming.search
  return target
}

async function proxyApi(request: Request, env: Env): Promise<Response> {
  const origin = parseApiOrigin(env.API_ORIGIN, env.ALLOW_LOCAL_HTTP === 'true')
  if (!origin || !env.ORIGIN_SECRET) {
    console.error('Worker mal configurado: API_ORIGIN ou ORIGIN_SECRET ausente/inválido')
    return json(503, 'CONFIGURACAO_INVALIDA', 'O serviço está temporariamente indisponível.')
  }
  const target = buildTarget(origin, new URL(request.url))

  const headers = new Headers(request.headers)
  const clientIp = request.headers.get('cf-connecting-ip')
  for (const name of STRIPPED_REQUEST_HEADERS) headers.delete(name)
  headers.set(SECRET_HEADER, env.ORIGIN_SECRET)
  if (clientIp) headers.set(IP_HEADER, clientIp)

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD'
  let upstream: Response
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      // nunca seguir redirecionamento: cookies e Authorization não podem ser reenviados a outro host
      redirect: 'manual',
    })
  } catch (e) {
    console.error('API indisponível', e instanceof Error ? e.name : 'erro')
    return json(
      502,
      'API_INDISPONIVEL',
      'A API não respondeu. Se ela estava em repouso, pode levar cerca de um minuto para acordar: tente novamente em instantes.',
      { 'retry-after': '30' },
    )
  }

  // new Response(body, init) preserva todos os Set-Cookie e o corpo em fluxo (SSE chega aos poucos).
  const response = new Response(upstream.body, upstream)
  response.headers.delete(SECRET_HEADER)
  response.headers.delete(IP_HEADER)
  const type = response.headers.get('content-type') ?? ''
  if (type.startsWith('text/event-stream')) {
    response.headers.set('cache-control', 'no-cache, no-transform')
    response.headers.set('x-accel-buffering', 'no')
  } else {
    response.headers.set('cache-control', 'no-store')
  }
  return response
}

async function servePhoto(request: Request, env: Env, pathname: string): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return json(405, 'METODO_NAO_PERMITIDO', 'Método não permitido.', { allow: 'GET, HEAD' })
  }
  const m = PHOTO_KEY.exec(pathname)
  if (!m) return json(404, 'NAO_ENCONTRADO', 'Imagem não encontrada.')
  const key = `products/${m[1]}`
  const headers = new Headers({
    'content-type': PHOTO_TYPES[m[2]],
    'x-content-type-options': 'nosniff',
    'cache-control': 'public, max-age=86400',
  })

  if (request.method === 'HEAD') {
    const meta = await env.PRODUCT_IMAGES.head(key)
    if (!meta) return json(404, 'NAO_ENCONTRADO', 'Imagem não encontrada.')
    headers.set('etag', meta.httpEtag)
    headers.set('content-length', String(meta.size))
    return new Response(null, { status: 200, headers })
  }
  const object = await env.PRODUCT_IMAGES.get(key, { onlyIf: request.headers })
  if (!object) return json(404, 'NAO_ENCONTRADO', 'Imagem não encontrada.')
  headers.set('etag', object.httpEtag)
  if (!('body' in object) || !object.body) {
    // pré-condição (If-None-Match) satisfeita: o navegador já tem a imagem
    return new Response(null, { status: 304, headers })
  }
  headers.set('content-length', String(object.size))
  return new Response(object.body, { status: 200, headers })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url)
    if (pathname === '/api' || pathname.startsWith('/api/')) return proxyApi(request, env)
    if (pathname === '/uploads' || pathname.startsWith('/uploads/')) return servePhoto(request, env, pathname)
    return env.ASSETS.fetch(request)
  },
} satisfies ExportedHandler<Env>
