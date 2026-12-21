import { EventEmitter } from "node:events"
import { HauzAPIError, HTTPError, RateLimitError, type APIErrorBody } from "../errors"
import { DEFAULT_API_URL } from "../util/Constants"
import { parseJSON, stringifyJSON } from "../util/json"

export type HTTPMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE"

/** Opções do cliente HTTP. */
export interface RESTOptions {
  /** Token do app: `App ID.SEGREDO` ou só `ID.SEGREDO`. */
  token: string
  /** URL base. Padrão: `https://hauz.dev/api/v1`. */
  baseURL?: string
  /** Tempo máximo por requisição em ms. Padrão: 15000. */
  timeout?: number
  /** Espera e repete sozinho em HTTP 429. Padrão: `true`. */
  retryOnRateLimit?: boolean
  /** Máximo de repetições por ratelimit. Padrão: 3. */
  maxRateLimitRetries?: number
  /** Maior espera aceita (ms) antes de desistir e lançar {@link RateLimitError}. Padrão: 60000. */
  maxRateLimitWait?: number
  /** `fetch` customizado (testes, proxies). */
  fetch?: typeof fetch
}

/** Descrição de uma requisição. */
export interface RequestOptions {
  method: HTTPMethod
  /** Caminho começando por `/`, relativo à base. */
  path: string
  query?: Record<string, string | number | boolean | undefined | null>
  /** Corpo JSON (use {@link intId} para campos inteiros de 64 bits). */
  body?: unknown
  /** Corpo binário (uploads). */
  file?: { data: Blob; contentType: string }
}

/** Eventos do {@link REST}. */
export interface RESTEvents {
  /** Cada requisição enviada. */
  request: [info: { method: string; path: string }]
  /** Ratelimit recebido. */
  rateLimit: [info: { method: string; path: string; endAt: Date; retryAfter: number; willRetry: boolean }]
}

/**
 * Cliente HTTP de baixo nível. Cuida de autenticação, JSON com IDs de 64 bits,
 * ratelimit e conversão de erros em {@link HauzAPIError}.
 *
 * Normalmente você usa os gerenciadores do {@link Client}; use `client.rest`
 * para chamar rotas sem helper.
 *
 * @example
 * const me = await client.rest.get("/user/profile")
 */
export class REST extends EventEmitter {
  readonly baseURL: string
  #token: string
  readonly options: Required<Omit<RESTOptions, "token" | "baseURL" | "fetch">> & { fetch: typeof fetch }

  constructor(options: RESTOptions) {
    super()
    this.baseURL = (options.baseURL ?? DEFAULT_API_URL).replace(/\/+$/, "")
    this.#token = REST.normalizeToken(options.token)
    this.options = {
      timeout: options.timeout ?? 15_000,
      retryOnRateLimit: options.retryOnRateLimit ?? true,
      maxRateLimitRetries: options.maxRateLimitRetries ?? 3,
      maxRateLimitWait: options.maxRateLimitWait ?? 60_000,
      fetch: options.fetch ?? fetch,
    }
  }

  /** Garante o prefixo `App ` no token. */
  static normalizeToken(token: string): string {
    const t = token.trim()
    return /^App\s+/i.test(t) ? `App ${t.replace(/^App\s+/i, "")}` : `App ${t}`
  }

  /** Cabeçalho `Authorization` pronto (usado também pelo gateway). */
  get authorization(): string {
    return this.#token
  }

  /** Troca o token (por exemplo, depois de resetá-lo). */
  setToken(token: string): this {
    this.#token = REST.normalizeToken(token)
    return this
  }

  get<T = unknown>(path: string, query?: RequestOptions["query"]): Promise<T> {
    return this.request<T>({ method: "GET", path, ...(query ? { query } : {}) })
  }
  post<T = unknown>(path: string, body?: unknown): Promise<T> {
    return this.request<T>({ method: "POST", path, body })
  }
  patch<T = unknown>(path: string, body?: unknown): Promise<T> {
    return this.request<T>({ method: "PATCH", path, body })
  }
  put<T = unknown>(path: string, body?: unknown): Promise<T> {
    return this.request<T>({ method: "PUT", path, body })
  }
  delete<T = unknown>(path: string, body?: unknown): Promise<T> {
    return this.request<T>({ method: "DELETE", path, body })
  }

  /** Monta a URL com query string (ignora `undefined`/`null`). */
  buildPath(path: string, query?: RequestOptions["query"]): string {
    if (!query) return path
    const qs = new URLSearchParams()
    for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null) qs.set(k, String(v))
    const s = qs.toString()
    return s ? `${path}?${s}` : path
  }

  /**
   * Faz a requisição.
   * @throws {RateLimitError} HTTP 429 sem mais tentativas.
   * @throws {HauzAPIError} qualquer outro erro da API.
   * @throws {HTTPError} falha de rede, timeout ou resposta sem JSON.
   */
  async request<T = unknown>(opts: RequestOptions): Promise<T> {
    const fullPath = this.buildPath(opts.path, opts.query)
    let attempt = 0
    for (;;) {
      this.emit("request", { method: opts.method, path: fullPath })
      const headers: Record<string, string> = { Authorization: this.#token, Accept: "application/json" }
      let body: string | Blob | undefined
      if (opts.file) {
        headers["Content-Type"] = opts.file.contentType
        body = opts.file.data
      } else if (opts.body !== undefined) {
        headers["Content-Type"] = "application/json"
        body = stringifyJSON(opts.body)
      } else if (opts.method !== "GET") {
        // Sem Content-Type o servidor trata DELETE/POST vazios como formulário cross-site (403).
        headers["Content-Type"] = "application/json"
      }

      let res: Response
      try {
        res = await this.options.fetch(this.baseURL + fullPath, {
          method: opts.method,
          headers,
          ...(body !== undefined ? { body } : {}),
          signal: AbortSignal.timeout(this.options.timeout),
        })
      } catch (err) {
        const timeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")
        throw new HTTPError(
          timeout ? `Tempo esgotado (${this.options.timeout}ms)` : `Falha de rede: ${(err as Error).message}`,
          null,
          opts.method,
          fullPath,
          err,
        )
      }

      const text = await res.text()
      let data: unknown
      if (text.length) {
        try {
          data = parseJSON(text)
        } catch {
          data = undefined
        }
      }

      if (res.ok) return data as T

      if (res.status === 429) {
        const err = new RateLimitError(opts.method, fullPath, data as APIErrorBody | undefined, res.headers.get("Retry-After"))
        const wait = Math.max(0, err.endAt.getTime() - Date.now())
        const willRetry =
          this.options.retryOnRateLimit && attempt < this.options.maxRateLimitRetries && wait <= this.options.maxRateLimitWait
        this.emit("rateLimit", { method: opts.method, path: fullPath, endAt: err.endAt, retryAfter: err.retryAfter, willRetry })
        if (!willRetry) throw err
        attempt++
        await new Promise((r) => setTimeout(r, wait + 50))
        continue
      }

      if (data && typeof data === "object") throw new HauzAPIError(res.status, opts.method, fullPath, data as APIErrorBody)
      throw new HTTPError(`HTTP ${res.status} ${res.statusText} sem corpo JSON`, res.status, opts.method, fullPath)
    }
  }
}
