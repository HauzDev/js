import { HauzValidationError } from "../errors"
import { mapAcknowledgment, type Acknowledgment } from "../managers/ProfileManager"
import { clean, pageQuery, requireAtLeastOne, type PageOptions } from "../managers/shared"
import { ChangeSocket } from "../gateway/ChangeSocket"
import type { Client } from "../client/Client"
import {
  Limits,
  type AcknowledgmentsFrom,
  type CommentsFrom,
  type FeedMuteKind,
  type Language,
  type PresenceStatus,
} from "../util/Constants"
import { resolveFile, type FileResolvable } from "../util/files"
import { camelize, intId, pathId, type Snowflake, type SnowflakeResolvable } from "../util/json"
import { Notification } from "./Notification"
import { Post } from "./Post"
import { Profile } from "./Profile"

/** Tipos de notificação que podem ser ligados/desligados. */
export interface NotificationSettings {
  mentions?: boolean
  comments?: boolean
  likes?: boolean
  reposts?: boolean
  quotes?: boolean
  /** Atalho para os três tipos de evento. */
  events?: boolean
  /** Outros tipos seguem o mesmo padrão (`follows`, `pollVotes`, `communityMembers`, `communityRoles`...). */
  [type: string]: boolean | undefined
}

/** Sinais de interesse registrados do app. */
export interface Interests {
  retentionDays: number
  authors: Array<{ name: string; score: number }>
  communities: unknown[]
  postTypes: unknown[]
}

const snake = (k: string) => k.replace(/[A-Z]/g, (c) => "_" + c.toLowerCase())

/**
 * O próprio app. Acesso: `client.user` (disponível depois de `client.login()`).
 *
 * É um {@link Profile} com métodos para a conta: editar perfil, notificações, status,
 * reconhecimentos, histórico, privacidade e preferências.
 */
export class ClientUser extends Profile {
  /** ID da conta do app (`GET /user/me`). */
  declare id: Snowflake

  /** @internal */
  async _load(): Promise<this> {
    const [me, profile] = await Promise.all([
      this.client.rest.get<{ id: Snowflake; username: string }>("/user/me"),
      this.client.rest.get("/user/profile"),
    ])
    this._patch(profile)
    this._patch(me)
    return this
  }

  private get rest() {
    return this.client.rest
  }

  /** `GET /user/me`: dados da conta do app. */
  fetchMe(): Promise<{ id: Snowflake; username: string }> {
    return this.rest.get("/user/me")
  }

  /** Recarrega o perfil do app (com `reputation` e `affiliatesCount`). */
  async fetchProfile(): Promise<this> {
    return this._patch(await this.rest.get("/user/profile"))
  }

  /**
   * Atualiza os dados públicos do app. Envie ao menos um campo.
   * @param options.username `A-Za-z0-9_`, 3 a 21 caracteres.
   * @param options.name até 50; `null` ou vazio remove.
   * @param options.bio até 160.
   * @param options.pronouns até 30.
   */
  async edit(options: { username?: string; name?: string | null; bio?: string; pronouns?: string }): Promise<this> {
    requireAtLeastOne(options)
    const L = Limits
    if (options.username !== undefined && (!/^[A-Za-z0-9_]+$/.test(options.username) || options.username.length < L.Username.min || options.username.length > L.Username.max))
      throw new HauzValidationError(`\`username\` deve ter ${L.Username.min} a ${L.Username.max} caracteres de A-Za-z0-9_.`)
    if (options.name && options.name.length > L.ProfileName) throw new HauzValidationError(`\`name\` aceita até ${L.ProfileName}.`)
    if (options.bio !== undefined && options.bio.length > L.ProfileBio) throw new HauzValidationError(`\`bio\` aceita até ${L.ProfileBio}.`)
    if (options.pronouns !== undefined && options.pronouns.length > L.ProfilePronouns)
      throw new HauzValidationError(`\`pronouns\` aceita até ${L.ProfilePronouns}.`)
    return this._patch(await this.rest.patch("/user/profile", clean({ ...options })))
  }

  /** Troca o avatar. @returns a chave da imagem. */
  async setAvatar(file: FileResolvable, contentType?: string): Promise<string> {
    const f = await resolveFile(file, contentType)
    return (await this.rest.request<{ avatar: string }>({ method: "PUT", path: "/user/profile/avatar", file: f })).avatar
  }
  /** Troca o banner. @returns a chave da imagem. */
  async setBanner(file: FileResolvable, contentType?: string): Promise<string> {
    const f = await resolveFile(file, contentType)
    return (await this.rest.request<{ banner: string }>({ method: "PUT", path: "/user/profile/banner", file: f })).banner
  }

  /** Quem pode enviar reconhecimentos ao app e comentar neles. */
  async setAcknowledgmentSettings(options: {
    acknowledgmentsFrom?: AcknowledgmentsFrom
    acknowledgmentCommentsFrom?: AcknowledgmentsFrom
  }): Promise<{ acknowledgmentsFrom: AcknowledgmentsFrom; acknowledgmentCommentsFrom: AcknowledgmentsFrom }> {
    requireAtLeastOne(options)
    return camelize(
      await this.rest.patch("/user/profile/settings", clean({
        acknowledgments_from: options.acknowledgmentsFrom,
        acknowledgment_comments_from: options.acknowledgmentCommentsFrom,
      })),
    )
  }

  /** Privacidade do perfil do app. */
  async setProfilePrivacy(options: {
    /** Pedidos para seguir passam a precisar de aprovação. */
    isPrivate?: boolean
    commentsFrom?: CommentsFrom
    /** Esconde de terceiros quem o app segue. */
    hideFollowRelations?: boolean
  }): Promise<{ isPrivate: boolean; commentsFrom: CommentsFrom; hideFollowRelations: boolean }> {
    requireAtLeastOne(options)
    return camelize(
      await this.rest.patch("/user/profile/privacy", clean({
        is_private: options.isPrivate,
        comments_from: options.commentsFrom,
        hide_follow_relations: options.hideFollowRelations,
      })),
    )
  }

  // ---- Reconhecimentos

  /** Reconhecimentos recebidos, inclusive pendentes. */
  async fetchAcknowledgments(options?: PageOptions & { status?: "pending" | "approved" }): Promise<Acknowledgment[]> {
    const raw = await this.rest.get<any[]>("/user/profile/acknowledgments", { ...pageQuery(options), status: options?.status })
    return raw.map((r) => mapAcknowledgment(this.client, r))
  }
  /** Aprova um reconhecimento para aparecer no perfil. @throws {HauzAPIError} `1001`. */
  async approveAcknowledgment(id: SnowflakeResolvable): Promise<{ id: Snowflake; isApproved: boolean }> {
    return camelize(await this.rest.patch(`/user/profile/acknowledgments/${pathId(id)}/approve`))
  }
  /** Tira um reconhecimento do perfil. @throws {HauzAPIError} `1001`. */
  async unapproveAcknowledgment(id: SnowflakeResolvable): Promise<{ id: Snowflake; isApproved: boolean }> {
    return camelize(await this.rest.patch(`/user/profile/acknowledgments/${pathId(id)}/unapprove`))
  }
  /** Recusa ou remove um reconhecimento. @throws {HauzAPIError} `1001`. */
  async deleteAcknowledgment(id: SnowflakeResolvable): Promise<void> {
    await this.rest.delete(`/user/profile/acknowledgments/${pathId(id)}`)
  }

  // ---- Bloqueios, histórico, XP

  /** Perfis bloqueados pelo app. */
  fetchBlocks(options?: PageOptions): Promise<Array<{ username: string }>> {
    return this.rest.get("/user/profile/blocks", pageQuery(options))
  }
  /** Postagens que o app marcou como vistas. */
  async fetchHistory(options?: PageOptions): Promise<Array<{ seenAt: Date; post: Post }>> {
    const raw = await this.rest.get<any[]>("/user/profile/history", pageQuery(options))
    return raw.map((r) => ({ seenAt: new Date(r.seen_at), post: new Post(this.client, r.post) }))
  }
  /** Limpa o histórico. */
  async clearHistory(): Promise<void> {
    await this.rest.delete("/user/profile/history")
  }
  /** Remove uma postagem do histórico. */
  async removeFromHistory(postId: SnowflakeResolvable): Promise<void> {
    await this.rest.delete(`/user/profile/history/${pathId(postId, "postId")}`)
  }
  /** XP do app (apps não exibem XP nem conquistas na página pública). */
  fetchXp(): Promise<{ xp: number; level: number }> {
    return this.rest.get("/user/profile/xp")
  }

  // ---- Notificações

  /** Notificações do perfil do app. `unread` conta as não lidas. */
  async fetchNotifications(options?: PageOptions & { unread?: boolean }): Promise<{ notifications: Notification[]; unread: number }> {
    const raw = await this.rest.get<any>("/user/me/notifications", { ...pageQuery(options), unread: options?.unread })
    return { notifications: (raw.notifications ?? []).map((n: any) => new Notification(this.client, n)), unread: raw.unread ?? 0 }
  }
  /** Marca notificações como lidas; sem `ids` marca todas. */
  async markNotificationsRead(ids?: SnowflakeResolvable[]): Promise<void> {
    await this.rest.post("/user/me/notifications/read", ids?.length ? { ids: ids.map((i) => intId(i, "ids")) } : undefined)
  }
  /** Apaga as notificações já lidas. */
  async deleteReadNotifications(): Promise<void> {
    await this.rest.delete("/user/me/notifications/read")
  }
  /** Quais tipos de notificação estão ligados. */
  async fetchNotificationSettings(): Promise<NotificationSettings> {
    return camelize(await this.rest.patch("/user/me/notifications"))
  }
  /** Liga/desliga tipos de notificação. */
  async setNotificationSettings(settings: NotificationSettings): Promise<NotificationSettings> {
    requireAtLeastOne(settings)
    const body: Record<string, boolean> = {}
    for (const [k, v] of Object.entries(settings)) if (v !== undefined) body[snake(k)] = v
    return camelize(await this.rest.patch("/user/me/notifications", body))
  }
  /**
   * WebSocket de notificações (`/user/me/notifications/ws`). Para apps, prefira o gateway
   * (`client.login()` + evento `notification`).
   */
  connectNotificationSocket(): Promise<ChangeSocket> {
    return ChangeSocket.open(this.client, "/user/me/notifications/ws")
  }

  // ---- Presença, mutes, interesses, preferências

  /** Status de presença escolhido. */
  async fetchStatus(): Promise<PresenceStatus> {
    return (await this.rest.get<{ status: PresenceStatus }>("/user/me/status")).status
  }
  /** Define o status (`available`, `dnd`, `afk` ou `offline`). */
  async setStatus(status: PresenceStatus): Promise<void> {
    if (!["available", "dnd", "afk", "offline"].includes(status)) throw new HauzValidationError("Status inválido.")
    await this.rest.put("/user/me/status", { status })
  }

  /** O que o app pediu para não ver recomendado. */
  fetchFeedMutes(): Promise<Array<{ kind: FeedMuteKind; target: string }>> {
    return this.rest.get("/user/me/feed-mutes")
  }
  /** Silencia comunidade, canal ou perfil nas recomendações. @throws {HauzAPIError} `5` alvo inexistente. */
  async addFeedMute(kind: FeedMuteKind, target: string | number): Promise<void> {
    if (!["COMMUNITY", "CHANNEL", "PROFILE"].includes(kind)) throw new HauzValidationError("`kind` inválido.")
    await this.rest.put("/user/me/feed-mutes", { kind, target: String(target) })
  }
  /** Remove um silenciamento. */
  async removeFeedMute(kind: FeedMuteKind, target: string | number): Promise<void> {
    await this.rest.delete(`/user/me/feed-mutes/${encodeURIComponent(kind)}/${encodeURIComponent(String(target))}`)
  }

  /** Sinais de interesse registrados do app. */
  async fetchInterests(): Promise<Interests> {
    return camelize(await this.rest.get("/user/me/interests"))
  }
  /** Apaga todos os sinais de interesse. */
  async clearInterests(): Promise<void> {
    await this.rest.delete("/user/me/interests")
  }

  /** Configurações gerais de privacidade (sem argumentos devolve as atuais). */
  async accountPrivacy(options?: { telemetryPostOpens?: boolean }): Promise<{ telemetryPostOpens: boolean }> {
    return camelize(await this.rest.patch("/user/me/privacy", options ? clean({ telemetry_post_opens: options.telemetryPostOpens }) : undefined))
  }

  /** Idioma salvo; com `language`, altera (`pt`, `en`, `es`, `fr`). */
  async language(language?: Language): Promise<Language> {
    if (language !== undefined && !["pt", "en", "es", "fr"].includes(language)) throw new HauzValidationError("Idioma inválido (pt, en, es, fr).")
    return (await this.rest.patch<{ language: Language }>("/user/me/language", language ? { language } : undefined)).language
  }

  /** Flags de teste ativas. */
  fetchFlags(): Promise<Record<string, boolean>> {
    return this.rest.get("/user/me/flags")
  }
}
