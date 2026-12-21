import { getAccessToken, refreshSession } from './client'
import type { LiveEvent } from './types'

/** Lê um fluxo "text/event-stream" e devolve os eventos completos. Isolada para ser testável. */
export function createSseParser(onEvent: (name: string, data: string) => void) {
  let buffer = ''
  let name = 'message'
  let data: string[] = []
  return (chunk: string) => {
    buffer += chunk
    let idx: number
    while ((idx = buffer.search(/\r?\n/)) >= 0) {
      const line = buffer.slice(0, idx)
      buffer = buffer.slice(buffer[idx] === '\r' ? idx + 2 : idx + 1)
      if (line === '') {
        if (data.length) onEvent(name, data.join('\n'))
        name = 'message'
        data = []
      } else if (line.startsWith(':')) {
        // comentário (ping de keep-alive)
      } else if (line.startsWith('event:')) {
        name = line.slice(6).trim()
      } else if (line.startsWith('data:')) {
        data.push(line.slice(5).replace(/^ /, ''))
      }
    }
  }
}

export type LiveStatus = 'connecting' | 'online' | 'offline'

/**
 * Conecta ao fluxo em tempo real do admin. Usa fetch (e não EventSource) porque precisa enviar o
 * cabeçalho Authorization. Reconecta sozinho com espera crescente.
 */
export function connectLiveEvents(onEvent: (e: LiveEvent) => void, onStatus: (s: LiveStatus) => void) {
  const controller = new AbortController()
  let stopped = false

  async function loop() {
    let attempt = 0
    while (!stopped) {
      onStatus('connecting')
      try {
        let res = await fetch('/api/admin/events/stream', {
          headers: { Authorization: `Bearer ${getAccessToken() ?? ''}`, Accept: 'text/event-stream' },
          signal: controller.signal,
        })
        if (res.status === 401) {
          await refreshSession()
          res = await fetch('/api/admin/events/stream', {
            headers: { Authorization: `Bearer ${getAccessToken() ?? ''}`, Accept: 'text/event-stream' },
            signal: controller.signal,
          })
        }
        if (!res.ok || !res.body) throw new Error('stream ' + res.status)
        onStatus('online')
        attempt = 0
        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        const parse = createSseParser((name, data) => {
          if (name === 'hello') return
          try {
            onEvent({ type: name, data: JSON.parse(data) } as LiveEvent)
          } catch {
            /* evento malformado: ignora */
          }
        })
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          parse(decoder.decode(value, { stream: true }))
        }
      } catch {
        if (stopped) return
      }
      if (stopped) return
      onStatus('offline')
      attempt++
      await new Promise((r) => setTimeout(r, Math.min(15000, 1000 * 2 ** Math.min(attempt, 4))))
    }
  }
  void loop()
  return () => {
    stopped = true
    controller.abort()
  }
}
