import { EventEmitter } from "node:events"
import WebSocket from "ws"
import { GatewayError, HauzValidationError } from "../errors"
import {
  GatewayCloseCodes,
  Limits,
  NotificationFlagsBitField,
} from "../util/Constants"

/** Opções do {@link Gateway}. */
export interface GatewayOptions {
  /** URL completa do WebSocket (padrão: `<base da API>/apps/gateway` com `wss`). */
  url: string
  /** Valor do cabeçalho `Authorization`. */
  authorization: string
  /** Reconecta sozinho depois de uma queda. Padrão: `true`. */
  reconnect?: boolean
  /** Maior espera entre tentativas, em ms. Padrão: 30000. */
  maxReconnectDelay?: number
  /** Flags de notificação iniciais. */
  notifications?: number
  /** Comunidades iniciais: nome → flags (`1` posts, `2` comentários, `3` ambos). */
  communities?: Record<string, number>
}

/** Mensagens do servidor. */
export type GatewayMessage =
  | { type: "ready" }
  | { type: "notification"; notification: any }
  | { type: "unread" }
  | { type: "subscribed"; scope?: "notifications"; community?: string; events: number }
  | { type: "unsubscribed"; community: string; reason?: string }
  | { type: "post"; event: "POST_CREATED" | "COMMENT_CREATED"; community: string; post: any }
  | { type: "error"; code: number; community?: string }

/** Eventos do {@link Gateway}. */
export interface GatewayEvents {
  /** Primeira conexão pronta. */
  ready: []
  /** Reconexão concluída (as inscrições já foram reenviadas). */
  resumed: []
  message: [message: GatewayMessage]
  /** Conexão fechada. `willReconnect` indica se haverá nova tentativa. */
  close: [code: number, reason: string, willReconnect: boolean]
  reconnecting: [attempt: number, delayMs: number]
  /** Token resetado/invalidado: não reconecte com o mesmo token. */
  invalidated: [code: number]
  error: [error: Error]
  debug: [message: string]
}

/**
 * Conexão WebSocket com `GET /apps/gateway`: notificações do perfil do app e
 * postagens/comentários das comunidades onde o app está instalado.
 *
 * Normalmente é usado via {@link Client} (`client.login()`); está exposto em
 * `client.gateway` para inscrições manuais.
 *
 * - Nada chega sem inscrição ({@link setNotifications}, {@link subscribe}).
 * - A inscrição vale só enquanto o socket está aberto; esta classe a **reenvia sozinha**
 *   ao reconectar. Eventos do período fora do ar **não** são reenviados: busque-os por
 *   `community.fetchFeed()`.
 * - Fechamentos `4001`/`4002` **não** reconectam (o token foi invalidado).
 */
export class Gateway extends EventEmitter {
  declare on: <K extends keyof GatewayEvents>(event: K, listener: (...args: GatewayEvents[K]) => void) => this
  declare once: <K extends keyof GatewayEvents>(event: K, listener: (...args: GatewayEvents[K]) => void) => this
  declare emit: <K extends keyof GatewayEvents>(event: K, ...args: GatewayEvents[K]) => boolean

  /** Flags de notificação desejadas. */
  notifications: number
  /** Inscrições desejadas por comunidade. */
  readonly communities = new Map<string, number>()
  /** `true` entre o `ready` e o fechamento. */
  ready = false

  private ws: WebSocket | null = null
  private destroyed = false
  private attempts = 0
  private everReady = false
  private timer: ReturnType<typeof setTimeout> | null = null

  constructor(private readonly options: GatewayOptions) {
    super()
    this.notifications = 0
    if (options.notifications) this.setNotifications(options.notifications)
    for (const [c, e] of Object.entries(options.communities ?? {})) this.subscribe(c, e)
  }

  /**
   * Abre a conexão e resolve quando o servidor envia `ready`.
   * @throws {GatewayError} HTTP 401 (`code 1`): token ausente/inválido/invalidado; ou fechamento 4001/4002.
   */
  connect(): Promise<void> {
    this.destroyed = false
    return new Promise((resolve, reject) => {
      this.open(resolve, reject)
    })
  }

  /** Encerra a conexão e desliga a reconexão. */
  destroy(): void {
    this.destroyed = true
    if (this.timer) clearTimeout(this.timer)
    this.ws?.close(1000)
    this.ws = null
    this.ready = false
  }

  /**
   * Define as notificações recebidas (soma de {@link NotificationFlags}). `0` para de receber.
   * @throws {HauzValidationError} se houver flag inexistente.
   */
  setNotifications(flags: number | NotificationFlagsBitField): void {
    const value = Number(flags)
    if (!Number.isInteger(value) || value < 0 || (value & ~NotificationFlagsBitField.All) !== 0)
      throw new HauzValidationError("Flags de notificação inválidas.")
    this.notifications = value
    this.send({ type: "subscribe_notifications", events: value })
  }

  /**
   * Inscreve o app nos eventos de uma comunidade. Repetir **troca** as flags; `0` cancela.
   * @param events `1` postagens, `2` comentários, `3` ambos.
   * @throws {HauzValidationError} flags inválidas ou mais de 130 comunidades neste socket.
   */
  subscribe(community: string, events: number = 3): void {
    if (!community) throw new HauzValidationError("Informe a comunidade.")
    if (![0, 1, 2, 3].includes(Number(events))) throw new HauzValidationError("`events` deve ser 0, 1, 2 ou 3.")
    if (events === 0) return this.unsubscribe(community)
    if (!this.communities.has(community) && this.communities.size >= Limits.GatewayCommunitiesPerSocket)
      throw new HauzValidationError(`Cada socket acompanha até ${Limits.GatewayCommunitiesPerSocket} comunidades.`)
    this.communities.set(community, Number(events))
    this.send({ type: "subscribe", community, events: Number(events) })
  }

  /** Cancela a inscrição numa comunidade. */
  unsubscribe(community: string): void {
    this.communities.delete(community)
    this.send({ type: "unsubscribe", community })
  }

  private send(payload: object): void {
    if (!this.ready || !this.ws) return
    const text = JSON.stringify(payload)
    if (Buffer.byteLength(text) > Limits.GatewayMessageBytes) throw new HauzValidationError("Mensagem do gateway acima de 1024 bytes.")
    this.ws.send(text)
  }

  private open(resolve?: () => void, reject?: (err: Error) => void): void {
    this.emit("debug", `Conectando em ${this.options.url}`)
    const ws = new WebSocket(this.options.url, { headers: { Authorization: this.options.authorization } })
    this.ws = ws
    let settled = false
    const fail = (err: Error) => {
      if (!settled && reject) {
        settled = true
        reject(err)
      }
    }

    ws.on("unexpected-response", (_req, res) => {
      const status = res.statusCode ?? 0
      const err = new GatewayError(status === 401 ? 1 : status, undefined, `Conexão recusada: HTTP ${status}${status === 401 ? " (token ausente, inválido ou invalidado)" : ""}`)
      this.destroyed = status === 401 ? true : this.destroyed
      if (status === 401) this.emit("invalidated", 401)
      fail(err)
      ws.terminate()
    })

    ws.on("message", (raw) => {
      let msg: GatewayMessage
      try {
        msg = JSON.parse(raw.toString())
      } catch {
        return this.emit("debug", "Mensagem inválida do gateway ignorada")
      }
      if (msg.type === "ready") {
        this.ready = true
        this.attempts = 0
        const resumed = this.everReady
        this.everReady = true
        // Reenvia as inscrições desejadas.
        if (this.notifications) this.send({ type: "subscribe_notifications", events: this.notifications })
        for (const [community, events] of this.communities) this.send({ type: "subscribe", community, events })
        if (!settled && resolve) {
          settled = true
          resolve()
        }
        this.emit(resumed ? "resumed" : "ready")
      }
      this.emit("message", msg)
    })

    ws.on("close", (code, reasonBuf) => {
      const reason = reasonBuf.toString()
      this.ready = false
      this.emit("debug", `Fechado: ${code} ${reason}`)
      const invalidated = code === GatewayCloseCodes.TokenInvalidated || code === GatewayCloseCodes.TooManySessions
      if (invalidated) {
        this.destroyed = true
        this.emit("invalidated", code)
      }
      const willReconnect = !this.destroyed && (this.options.reconnect ?? true) && this.everReady
      this.emit("close", code, reason, willReconnect)
      if (!settled) {
        fail(new GatewayError(code, undefined, `Gateway fechado antes do ready (${code}${invalidated ? ": token invalidado" : ""})`))
      }
      if (willReconnect) this.scheduleReconnect(code)
    })

    ws.on("error", (err) => {
      if (!settled) fail(err)
      else this.emit("error", err)
    })
  }

  private scheduleReconnect(code: number): void {
    this.attempts++
    const max = this.options.maxReconnectDelay ?? 30_000
    let delay = Math.min(1000 * 2 ** (this.attempts - 1), max)
    // 1013: conexões demais ou reinício — espere mais.
    if (code === GatewayCloseCodes.TryAgainLater) delay = Math.max(delay, 5000)
    this.emit("reconnecting", this.attempts, delay)
    this.timer = setTimeout(() => {
      if (!this.destroyed) this.open(undefined, (err) => this.emit("error", err))
    }, delay)
  }
}
