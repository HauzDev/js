import { ErrorCodeMessages, GatewayErrorCodes } from "../util/Constants"
import { describeRouteError } from "./routeErrors"

/** Classe base de todos os erros da biblioteca. */
export class HauzError extends Error {
  constructor(message: string) {
    super(message)
    this.name = new.target.name
  }
}

/** Corpo de erro devolvido pela API. */
export interface APIErrorBody {
  code?: number
  message?: string
  timestamp?: string
  end_at?: number
}

/**
 * Erro devolvido pela API (qualquer status ≥ 400, exceto 429, que é {@link RateLimitError}).
 *
 * `code` é o código do corpo (`1`, `5`, `14`, `1001`...). Códigos gerais estão em
 * {@link ErrorCodes}; códigos `≥ 1001` são próprios da rota e `description` traz o
 * significado documentado para a rota que falhou.
 */
export class HauzAPIError extends HauzError {
  /** Status HTTP. */
  readonly status: number
  /** Código do corpo (ou o status, quando o corpo não traz `code`). */
  readonly code: number
  /** Método HTTP da requisição. */
  readonly method: string
  /** Caminho da requisição (sem a base). */
  readonly path: string
  /** Momento em que o servidor registrou o erro. */
  readonly timestamp?: Date
  /** Corpo bruto. */
  readonly body: APIErrorBody | undefined
  /** Significado documentado do código nesta rota. */
  readonly description: string

  constructor(status: number, method: string, path: string, body?: APIErrorBody) {
    const code = body?.code ?? status
    const description =
      describeRouteError(method, path, code) ?? ErrorCodeMessages[code] ?? "Erro desconhecido."
    super(`[${status}/${code}] ${method} ${path}: ${body?.message ?? description}`)
    this.status = status
    this.code = code
    this.method = method
    this.path = path
    this.body = body
    this.description = description
    if (body?.timestamp) this.timestamp = new Date(body.timestamp)
  }

  /** `true` se a rota é bloqueada para apps (HTTP 403, `code: 12`). */
  get blockedForApps(): boolean {
    return this.status === 403 && this.code === 12
  }
  /** `true` se o token é inválido/invalidado (HTTP 401, `code: 1`). */
  get unauthenticated(): boolean {
    return this.status === 401
  }
  /** `true` se for 404. */
  get notFound(): boolean {
    return this.status === 404
  }
}

/**
 * Ratelimit (HTTP 429, `code: 4`). O limite é individual por app (por token).
 * Por padrão o {@link REST} espera `retryAfter` e tenta de novo; este erro só
 * chega ao código se as tentativas acabarem ou `retryOnRateLimit` for `false`.
 */
export class RateLimitError extends HauzAPIError {
  /** Quando a próxima requisição volta a ser aceita. */
  readonly endAt: Date
  /** Espera necessária, em segundos (cabeçalho `Retry-After`). */
  readonly retryAfter: number

  constructor(method: string, path: string, body: APIErrorBody | undefined, retryAfterHeader?: string | null) {
    super(429, method, path, { ...body, code: 4 })
    const endAt = body?.end_at ?? Date.now() + 1000
    this.endAt = new Date(endAt)
    this.retryAfter = retryAfterHeader ? Number(retryAfterHeader) : Math.max(0, (endAt - Date.now()) / 1000)
  }
}

/** Resposta inesperada (HTTP de erro sem JSON, ou falha de rede/timeout). */
export class HTTPError extends HauzError {
  constructor(
    message: string,
    readonly status: number | null,
    readonly method: string,
    readonly path: string,
    override readonly cause?: unknown,
  ) {
    super(message)
  }
}

/** Argumento inválido detectado **antes** de enviar a requisição. */
export class HauzValidationError extends HauzError {
  constructor(message: string) {
    super(message)
  }
}

/** Erro devolvido pelo gateway (mensagem `error`) ou falha de conexão. */
export class GatewayError extends HauzError {
  /** Código do gateway ({@link GatewayErrorCodes}). */
  readonly code: number
  /** Comunidade a que o erro se refere, se houver. */
  readonly community?: string

  constructor(code: number, community?: string, message?: string) {
    super(message ?? `${GATEWAY_MESSAGES[code] ?? "Erro do gateway."}${community ? ` (comunidade: ${community})` : ""}`)
    this.code = code
    if (community !== undefined) this.community = community
  }
}

const GATEWAY_MESSAGES: Record<number, string> = {
  [GatewayErrorCodes.InvalidMessage]: "Mensagem, tipo ou flags inválidos.",
  [GatewayErrorCodes.CommunityNotFound]: "A comunidade não existe.",
  [GatewayErrorCodes.NotInstalled]: "O app não está instalado na comunidade.",
  [GatewayErrorCodes.TooMany]: "Comunidades demais neste socket, ou conexões demais.",
}

export { describeRouteError, ROUTE_ERRORS } from "./routeErrors"
