import { Client, type ClientOptions } from "../src"

export interface Call {
  method: string
  /** Caminho + query, sem a base. */
  path: string
  body: string
  json: any
  headers: Headers
  blob?: Blob
}

export type Responder = (call: Call) => unknown

/** Resposta pronta com status e corpo JSON (texto cru preserva IDs de 64 bits). */
export function reply(body: unknown, status = 200): Response {
  const text = body === undefined ? "" : typeof body === "string" ? body : JSON.stringify(body)
  return new Response(status === 204 ? null : text, { status, headers: { "content-type": "application/json" } })
}

/**
 * Cliente com `fetch` falso: registra as chamadas em `calls` e responde com `responder`
 * (devolva um `Response`, um objeto JSON, ou nada para `{}`).
 */
export function mockClient(responder: Responder = () => ({}), options: ClientOptions = {}) {
  const calls: Call[] = []
  const fetchMock = (async (url: string | URL | Request, init?: RequestInit) => {
    const full = String(url)
    const path = full.replace("https://hauz.dev/api/v1", "")
    const body = init?.body
    const call: Call = {
      method: String(init?.method),
      path,
      body: typeof body === "string" ? body : "",
      json: typeof body === "string" && body ? JSON.parse(body) : undefined,
      headers: new Headers(init?.headers as ConstructorParameters<typeof Headers>[0]),
      ...(body instanceof Blob ? { blob: body } : {}),
    }
    calls.push(call)
    const out = responder(call)
    if (out instanceof Response) return out
    return reply(out ?? {})
  }) as unknown as typeof fetch
  const client = new Client({ token: "1.segredo", ...options, rest: { fetch: fetchMock, ...options.rest } })
  return { client, calls, last: () => calls[calls.length - 1]! }
}

export const RAW_POST = (id = "291034857736212481", extra: Record<string, unknown> = {}) => ({
  id,
  type: "POST",
  fragments: [{ id: 1, type: "TEXT", content: "olá" }],
  author: { username: "meu_app" },
  score: 0,
  created_at: "2026-12-18T12:00:00Z",
  ...extra,
})
