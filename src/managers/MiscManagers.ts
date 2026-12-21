import { eventBody } from "./CommunityManagers"
import { HauzValidationError } from "../errors"
import type { EventBuilder, EventData } from "../builders"
import type { Client } from "../client/Client"
import { Post, type EventFragment } from "../structures/Post"
import type { ProfileSummary } from "../structures/Profile"
import { FeedTab } from "../util/Constants"
import { resolveFile, type FileResolvable } from "../util/files"
import { camelize, pathId, type SnowflakeResolvable } from "../util/json"
import { checkSearchQuery, pageQuery, requireAtLeastOne, type PageOptions } from "./shared"

/** Opções do feed. */
export interface FeedOptions extends PageOptions {
  /** Vazio: "Para você". `following`, `friends`, `communities` ou `profile`. */
  tab?: FeedTab
}

/** Feed do app. Acesso: `client.feed`. */
export class FeedManager {
  constructor(readonly client: Client) {}

  /**
   * Feed: postagens de quem o app segue (apps não seguem ninguém) e dos canais das comunidades onde está.
   * `page=0` começa do topo; `page=1, 2...` continuam sem repetir.
   *
   * Postagens de app fora de comunidade só aparecem no feed de quem segue o app; as em comunidade aparecem
   * para quem está na comunidade.
   * @throws {HauzAPIError} `5` `tab` inválida.
   */
  async fetch(options?: FeedOptions): Promise<Post[]> {
    if (options?.tab !== undefined && !Object.values(FeedTab).includes(options.tab))
      throw new HauzValidationError(`\`tab\` inválida. Use: ${Object.values(FeedTab).map((t) => `"${t}"`).join(", ")}.`)
    const raw = await this.client.rest.get<any[]>("/feed", { ...pageQuery(options), tab: options?.tab || undefined })
    return raw.map((r) => new Post(this.client, r))
  }
}

/** Filtros de busca de postagens/comentários. */
export interface SearchOptions {
  /** 1 a 50 (padrão 20). */
  limit?: number
  /** Restringe a uma comunidade. */
  community?: string
  /** Restringe a um canal. */
  channelId?: SnowflakeResolvable
}

/** Busca. Acesso: `client.search`. Só inclui o que o app pode ver. */
export class SearchManager {
  constructor(readonly client: Client) {}

  private query(q: string, o?: SearchOptions) {
    checkSearchQuery(q)
    if (o?.limit !== undefined && (!Number.isInteger(o.limit) || o.limit < 1 || o.limit > 50))
      throw new HauzValidationError("`limit` deve estar entre 1 e 50.")
    return {
      q,
      limit: o?.limit,
      community: o?.community,
      channel: o?.channelId !== undefined ? pathId(o.channelId, "channelId") : undefined,
    }
  }

  /**
   * Postagens por texto (comunidades onde o app está instalado e as próprias).
   * @param q 1 a 100 caracteres.
   * @throws {HauzAPIError} `5` parâmetros inválidos.
   */
  async posts(q: string, options?: SearchOptions): Promise<Post[]> {
    const raw = await this.client.rest.get<any[]>("/search/posts", this.query(q, options))
    return raw.map((r) => new Post(this.client, r))
  }

  /** Comentários por texto (mesmos parâmetros e filtro de `posts`). */
  async comments(q: string, options?: SearchOptions): Promise<Post[]> {
    const raw = await this.client.rest.get<any[]>("/search/comments", this.query(q, options))
    return raw.map((r) => new Post(this.client, r))
  }

  /** Perfis por username ou nome (só quem interagiu com o app ou divide comunidade com ele). */
  async profiles(q: string, options?: { limit?: number }): Promise<ProfileSummary[]> {
    const { community: _c, channel: _ch, ...query } = this.query(q, options)
    return camelize(await this.client.rest.get("/search/profiles", query))
  }
}

/** Resultado de inscrição em evento. */
export interface AttendanceResult {
  eventId: string
  attending: boolean
  attendees: number
}

/** Edição de evento (envie ao menos um campo). */
export type EventEditOptions = Partial<Omit<EventData, "channelId">>

/** Eventos pelo ID do fragmento `EVENT`. Acesso: `client.events`. Para criar/listar, use `community.events`. */
export class EventManager {
  constructor(readonly client: Client) {}
  private get rest() {
    return this.client.rest
  }

  /**
   * Inscreve o app no evento (repetir não muda nada). `id` é o `id` do fragmento `EVENT`.
   * @throws {HauzAPIError} `1001` não existe ou não é visível, `1002` o evento já começou.
   */
  async attend(id: SnowflakeResolvable): Promise<AttendanceResult> {
    return camelize(await this.rest.post(`/events/${pathId(id)}/attendees`))
  }

  /** Cancela a inscrição. @throws {HauzAPIError} `1001`. */
  async unattend(id: SnowflakeResolvable): Promise<AttendanceResult> {
    return camelize(await this.rest.delete(`/events/${pathId(id)}/attendees`))
  }

  /**
   * Edita o evento. Exige *Gerenciar eventos* na comunidade.
   * @throws {HauzAPIError} `1001`, `1002` já começou, `1003` campos inválidos, `14`.
   */
  async edit(id: SnowflakeResolvable, options: EventEditOptions | EventBuilder): Promise<EventFragment> {
    const d = "toJSON" in options ? options.toJSON() : options
    requireAtLeastOne(d)
    const res = await this.rest.patch<{ event: unknown }>(`/events/${pathId(id)}`, eventBody(d, true))
    return camelize(res.event)
  }

  /**
   * Começa o evento agora; os inscritos recebem `EVENT_STARTED`. Exige *Gerenciar eventos*.
   * @throws {HauzAPIError} `1001`, `1002` já começou, `14`.
   */
  async start(id: SnowflakeResolvable): Promise<EventFragment> {
    const res = await this.rest.post<{ event: unknown }>(`/events/${pathId(id)}/start`)
    return camelize(res.event)
  }
}

/** Resultado de upload de imagem. */
export interface UploadedImage {
  /** Use em `pid` de um fragmento `IMAGE`, em até 24 horas. */
  id: string
  width: number
  height: number
  animated: boolean
}
export interface UploadedFile {
  id: string
  name: string
  size: number
}
export interface UploadedVideo {
  id: string
  format: "mp4" | "webm" | string
  width: number
  height: number
  size: number
  /** Vídeo sem áudio é exibido como GIF. */
  animated: boolean
}

/** Upload de mídia. Acesso: `client.media`. */
export class MediaManager {
  constructor(readonly client: Client) {}

  /** Envia uma imagem ou GIF de postagem. Use `id` em `PostOptions.images` / fragmento `IMAGE`. */
  async uploadImage(file: FileResolvable, contentType?: string): Promise<UploadedImage> {
    const f = await resolveFile(file, contentType)
    return this.client.rest.request({ method: "POST", path: "/media", file: f })
  }

  /** Envia o arquivo de código de um fragmento `FILE` (`name`, ex.: `main.go`). */
  async uploadFile(file: FileResolvable, name: string, contentType?: string): Promise<UploadedFile> {
    if (!name) throw new HauzValidationError("`name` é obrigatório.")
    const f = await resolveFile(file, contentType)
    return this.client.rest.request({ method: "POST", path: "/media/file", query: { name }, file: f })
  }

  /**
   * Envia um vídeo (MP4 ou WebM).
   * @throws {HauzAPIError} `1001` (HTTP 503): envio de vídeo indisponível no servidor.
   */
  async uploadVideo(file: FileResolvable, contentType?: string): Promise<UploadedVideo> {
    const f = await resolveFile(file, contentType)
    return this.client.rest.request({ method: "POST", path: "/media/video", file: f })
  }
}

