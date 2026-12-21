import { EventEmitter } from "node:events"
import { Gateway } from "../gateway/Gateway"
import type { GatewayMessage } from "../gateway/Gateway"
import { GatewayError, HauzError } from "../errors"
import { CommunityManager } from "../managers/CommunityManager"
import { EventManager, FeedManager, MediaManager, SearchManager } from "../managers/MiscManagers"
import { PostManager } from "../managers/PostManager"
import { ProfileManager } from "../managers/ProfileManager"
import { REST, type RESTEvents, type RESTOptions } from "../rest/REST"
import { ClientUser } from "../structures/ClientUser"
import { Notification } from "../structures/Notification"
import { Post } from "../structures/Post"
import type { CacheOptions } from "../util/Cache"
import { DEFAULT_API_URL } from "../util/Constants"

/** Opções do {@link Client}. */
export interface ClientOptions {
  /** Token do app (`App ID.SEGREDO` ou `ID.SEGREDO`). Também aceito em `login()` ou em `HAUZ_TOKEN`. */
  token?: string
  /** URL base da API. Padrão: `https://hauz.dev/api/v1`. */
  baseURL?: string
  /** URL do site, usada nos links (`post.url`, `app.inviteURL`). Padrão: `https://hauz.dev`. */
  webURL?: string
  /** Opções extras do cliente HTTP. */
  rest?: Partial<Omit<RESTOptions, "token" | "baseURL">>
  /**
   * Notificações do perfil do app a receber (soma de {@link NotificationFlags}, ou use
   * {@link NotificationFlagsBitField}). Padrão: `0` (nenhuma).
   */
  notifications?: number
  /**
   * Comunidades a acompanhar no gateway: nome → eventos (`1` postagens, `2` comentários, `3` ambos).
   * @example { sala: 3 }
   */
  communities?: Record<string, number>
  /**
   * Cache de postagens e perfis (LRU). Padrão: 1.000.000 de entradas cada, sem expiração.
   * Use `false` para desligar.
   */
  cache?: CacheOptions | false
  /** Conectar ao gateway no `login()`. Padrão: `true`. */
  gateway?: boolean
  /** Reconectar o gateway sozinho. Padrão: `true`. */
  reconnect?: boolean
}

/** Eventos do {@link Client}. */
export interface ClientEvents {
  /** Login concluído e gateway conectado (ou só login, com `gateway: false`). */
  ready: [client: Client]
  /** O gateway reconectou e reenviou as inscrições. */
  resumed: []
  /** Nova notificação (só dos tipos inscritos). */
  notification: [notification: Notification]
  /** Algo mudou nas notificações: busque de novo com `client.user.fetchNotifications()`. */
  unread: []
  /** Postagem nova numa comunidade inscrita (inclui citações, reposts e eventos). */
  postCreate: [post: Post]
  /** Comentário novo numa comunidade inscrita. */
  commentCreate: [post: Post]
  /** Inscrição confirmada. `community` ausente = notificações. */
  subscribed: [info: { community?: string; events: number }]
  /** Inscrição cancelada; `reason: "uninstalled"` quando o app foi desinstalado da comunidade. */
  unsubscribed: [community: string, reason?: string]
  /** O gateway recusou uma mensagem (códigos em {@link GatewayErrorCodes}). */
  gatewayError: [error: GatewayError]
  /** Conexão do gateway fechada. */
  gatewayClose: [code: number, reason: string, willReconnect: boolean]
  gatewayReconnecting: [attempt: number, delayMs: number]
  /** Token resetado/invalidado (4001/4002 ou HTTP 401). Não reconecte com o mesmo token. */
  tokenInvalidated: [code: number]
  /** Ratelimit recebido pela API REST. */
  rateLimit: [info: RESTEvents["rateLimit"][0]]
  /** Mensagens de depuração. */
  debug: [message: string]
  /** Falhas inesperadas (socket, handlers). */
  error: [error: Error]
}

/**
 * Ponto de entrada da biblioteca.
 *
 * @example
 * import { Client, NotificationFlagsBitField } from "hauz.js"
 *
 * const client = new Client({
 *   notifications: new NotificationFlagsBitField(["Mention"]).bitfield,
 *   communities: { sala: 3 },
 * })
 *
 * client.on("ready", () => console.log(`Online como ${client.user.username}`))
 * client.on("notification", async (n) => {
 *   if (n.type === "MENTION") await (await n.fetchPost()).reply("Oi!")
 * })
 *
 * await client.login(process.env.HAUZ_TOKEN)
 */
export class Client extends EventEmitter<ClientEvents> {
  readonly options: ClientOptions
  /** Cliente HTTP de baixo nível. */
  readonly rest: REST
  /** Conexão com o gateway (criada em `login()`). */
  gateway: Gateway | null = null
  /** O próprio app. Disponível depois de `login()`. */
  user!: ClientUser
  /** URL do site, para montar links. */
  readonly webURL: string

  readonly posts = new PostManager(this)
  readonly profiles = new ProfileManager(this)
  readonly communities = new CommunityManager(this)
  readonly feed = new FeedManager(this)
  readonly search = new SearchManager(this)
  readonly events = new EventManager(this)
  readonly media = new MediaManager(this)

  private loggedIn = false

  constructor(options: ClientOptions = {}) {
    super()
    this.options = options
    if (options.cache) for (const c of [this.posts.cache, this.profiles.cache]) {
      if (options.cache.maxSize !== undefined) c.maxSize = options.cache.maxSize
      if (options.cache.ttl !== undefined) c.ttl = options.cache.ttl
    }
    this.webURL = (options.webURL ?? "https://hauz.dev").replace(/\/+$/, "")
    this.rest = new REST({ token: options.token ?? "", baseURL: options.baseURL ?? DEFAULT_API_URL, ...options.rest })
    this.rest.on("rateLimit", (info) => this.emit("rateLimit", info))
    this.rest.on("request", (info) => this.emit("debug", `${info.method} ${info.path}`))
  }

  /** `true` depois do `login()`. */
  get isReady(): boolean {
    return this.loggedIn
  }

  /** URL do gateway (`wss://.../apps/gateway`). */
  get gatewayURL(): string {
    return `${this.rest.baseURL.replace(/^http/, "ws")}/apps/gateway`
  }

  /**
   * Autentica, carrega `client.user` e (por padrão) conecta ao gateway.
   * Resolve quando tudo está pronto; o evento `ready` é emitido em seguida.
   *
   * @param token `App ID.SEGREDO` ou `ID.SEGREDO`. Padrão: `options.token`, depois `process.env.HAUZ_TOKEN`.
   * @throws {HauzError} se não houver token.
   * @throws {HauzAPIError} `401`/`code 1` token inválido ou invalidado.
   * @throws {GatewayError} falha ao abrir o gateway.
   */
  async login(token?: string): Promise<string> {
    const t = token ?? this.options.token ?? process.env.HAUZ_TOKEN
    if (!t) throw new HauzError("Token ausente: passe-o em login(), em new Client({ token }) ou em HAUZ_TOKEN.")
    this.rest.setToken(t)
    this.user = await new ClientUser(this, {})._load()
    this.loggedIn = true

    if (this.options.gateway !== false) await this.connectGateway()
    this.emit("ready", this)
    return t
  }

  /** Abre (ou reabre) o gateway e liga os eventos do cliente. */
  async connectGateway(): Promise<Gateway> {
    this.gateway?.destroy()
    const gw = new Gateway({
      url: this.gatewayURL,
      authorization: this.rest.authorization,
      reconnect: this.options.reconnect ?? true,
      ...(this.options.notifications ? { notifications: this.options.notifications } : {}),
      ...(this.options.communities ? { communities: this.options.communities } : {}),
    })
    this.gateway = gw
    gw.on("message", (m) => this.handleGatewayMessage(m))
    gw.on("resumed", () => this.emit("resumed"))
    gw.on("close", (code, reason, will) => this.emit("gatewayClose", code, reason, will))
    gw.on("reconnecting", (a, d) => this.emit("gatewayReconnecting", a, d))
    gw.on("invalidated", (code) => this.emit("tokenInvalidated", code))
    gw.on("debug", (m) => this.emit("debug", m))
    gw.on("error", (e) => this.emitError(e))
    await gw.connect()
    return gw
  }

  /**
   * Acompanha uma comunidade no gateway (`events`: `1` postagens, `2` comentários, `3` ambos).
   * Funciona antes ou depois do `login()`.
   */
  subscribeCommunity(name: string, events: number = 3): void {
    if (this.gateway) this.gateway.subscribe(name, events)
    else {
      this.options.communities ??= {}
      this.options.communities[name] = events
    }
  }
  /** Deixa de acompanhar uma comunidade. */
  unsubscribeCommunity(name: string): void {
    if (this.gateway) this.gateway.unsubscribe(name)
    else delete this.options.communities?.[name]
  }
  /** Define as notificações recebidas (soma de flags). */
  subscribeNotifications(flags: number): void {
    if (this.gateway) this.gateway.setNotifications(flags)
    else this.options.notifications = flags
  }

  /** Encerra o gateway. O cliente pode logar de novo depois. */
  destroy(): void {
    this.gateway?.destroy()
    this.gateway = null
    this.loggedIn = false
  }

  private emitError(error: Error): void {
    if (this.listenerCount("error") > 0) this.emit("error", error)
    else console.error("[hauz.js] erro sem listener:", error)
  }

  private handleGatewayMessage(m: GatewayMessage): void {
    try {
      switch (m.type) {
        case "notification":
          this.emit("notification", new Notification(this, m.notification))
          break
        case "unread":
          this.emit("unread")
          break
        case "post": {
          const post = this.posts._cache(new Post(this, m.post, m.community))
          this.emit(m.event === "POST_CREATED" ? "postCreate" : "commentCreate", post)
          break
        }
        case "subscribed":
          this.emit("subscribed", { ...(m.community ? { community: m.community } : {}), events: m.events })
          break
        case "unsubscribed":
          this.emit("unsubscribed", m.community, m.reason)
          break
        case "error":
          this.emit("gatewayError", new GatewayError(m.code, m.community))
          break
      }
    } catch (err) {
      this.emitError(err as Error)
    }
  }
}
