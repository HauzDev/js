import { Cache } from "../util/Cache"
import { HauzValidationError } from "../errors"
import type { Client } from "../client/Client"
import { Post } from "../structures/Post"
import { Profile, type PairRelationship, type ProfilePostsOptions, type ProfileSummary, type Relationship } from "../structures/Profile"
import { Limits, ReportReason } from "../util/Constants"
import { camelize, pathId, type Snowflake, type SnowflakeResolvable } from "../util/json"
import { clean, pageQuery, type PageOptions } from "./shared"

const enc = encodeURIComponent

/** Reconhecimento (mensagem pública aprovada pelo perfil). */
export interface Acknowledgment {
  id: Snowflake
  sender?: Profile
  message: string
  isApproved: boolean
  comments?: Array<{ id: Snowflake; author: Profile; content: string; createdAt: Date }>
}

/** @internal */
export function mapAcknowledgment(client: Client, raw: any): Acknowledgment {
  const c = camelize<any>(raw)
  if (raw.sender) c.sender = new Profile(client, raw.sender)
  if (Array.isArray(raw.comments))
    c.comments = raw.comments.map((k: any) => ({ ...camelize<any>(k), author: new Profile(client, k.author) }))
  return c
}

/** @internal */
export function checkReport(reason: string, details?: string): void {
  if (!Object.values(ReportReason).includes(reason as ReportReason))
    throw new HauzValidationError(`Motivo de denúncia inválido: ${reason}. Use: ${Object.values(ReportReason).join(", ")}.`)
  if (details !== undefined && details.length > Limits.ReportDetails)
    throw new HauzValidationError(`\`details\` aceita até ${Limits.ReportDetails} caracteres.`)
}

/**
 * Perfis. Acesso: `client.profiles`.
 *
 * Para apps, só são visíveis perfis que interagiram com as postagens do app ou
 * dividem uma comunidade com ele; os demais respondem 404 (`1001`).
 */
export class ProfileManager {
  /** Perfis já vistos, por username em minúsculas. */
  readonly cache: Cache<string, Profile>

  constructor(readonly client: Client) {
    this.cache = new Cache(client.options?.cache || undefined)
  }
  private get rest() {
    return this.client.rest
  }

  /**
   * Perfil público.
   * @throws {HauzAPIError} `1001` (404): não existe, não é visível ao app ou está suspenso.
   */
  async fetch(username: string, options: { force?: boolean } = {}): Promise<Profile> {
    const key = username.toLowerCase()
    if (!options.force) {
      const hit = this.cache.get(key)
      if (hit) return hit
    }
    const p = new Profile(this.client, await this.rest.get(`/profiles/${enc(username)}`))
    if (this.client.options.cache !== false) this.cache.set(key, p)
    return p
  }

  /** Postagens do perfil. */
  async fetchPosts(username: string, options?: ProfilePostsOptions): Promise<Post[]> {
    const raw = await this.rest.get<any[]>(`/profiles/${enc(username)}/posts`, {
      ...pageQuery(options),
      type: options?.type,
      scope: options?.scope,
      sort: options?.sort,
    })
    return raw.map((r) => new Post(this.client, r))
  }

  /** Seguidores. @throws {HauzAPIError} `1001` não existe, `1002` relações ocultas ou perfil privado. */
  async fetchFollowers(username: string, options?: PageOptions): Promise<ProfileSummary[]> {
    return camelize(await this.rest.get(`/profiles/${enc(username)}/followers`, pageQuery(options)))
  }

  /** Perfis que o perfil segue. @throws {HauzAPIError} `1001`, `1002`. */
  async fetchFollows(username: string, options?: PageOptions): Promise<ProfileSummary[]> {
    return camelize(await this.rest.get(`/profiles/${enc(username)}/follows`, pageQuery(options)))
  }

  /** Relação entre o app e o perfil. Apps não seguem ninguém: `youFollow` é sempre `null`. */
  async fetchRelationship(username: string): Promise<Relationship> {
    const raw = await this.rest.get<any>(`/profiles/${enc(username)}/following`)
    const c = camelize<any>(raw)
    c.youMarkedBest = raw.you_marked_best
    c.theyMarkedBest = raw.they_marked_best
    return c
  }

  /**
   * Relação entre dois perfis (só seguimentos aceitos).
   * @throws {HauzAPIError} `1001` algum perfil não existe, `1002` perfil privado ou com relações ocultas.
   */
  async fetchRelationshipBetween(username: string, other: string): Promise<PairRelationship> {
    return camelize(await this.rest.get(`/profiles/${enc(username)}/following/${enc(other)}`))
  }

  /** Perfis filiados a uma organização. */
  async fetchAffiliates(username: string, options?: PageOptions): Promise<Array<{ username: string }>> {
    return this.rest.get(`/profiles/${enc(username)}/affiliates`, pageQuery(options))
  }

  /**
   * Aceita um pedido para seguir o app (`appUsername` é o próprio app).
   * @throws {HauzAPIError} `1001` perfil ou pedido não existe.
   */
  async acceptFollowRequest(appUsername: string, requester: string): Promise<void> {
    await this.rest.post(`/profiles/${enc(appUsername)}/follow-requests/${enc(requester)}/accept`)
  }

  /** Recusa um pedido para seguir o app. @throws {HauzAPIError} `1001`. */
  async declineFollowRequest(appUsername: string, requester: string): Promise<void> {
    await this.rest.delete(`/profiles/${enc(appUsername)}/follow-requests/${enc(requester)}`)
  }

  /** Reconhecimentos aprovados do perfil. @throws {HauzAPIError} `1001`, `1002` perfil privado. */
  async fetchAcknowledgments(username: string, options?: PageOptions): Promise<Acknowledgment[]> {
    const raw = await this.rest.get<any[]>(`/profiles/${enc(username)}/acknowledgments`, pageQuery(options))
    return raw.map((r) => mapAcknowledgment(this.client, r))
  }

  /**
   * Envia um reconhecimento (fica pendente até o perfil aprovar). Os dois precisam ser amigos
   * e o perfil precisa aceitar de você.
   * @param message 1 a 500 caracteres.
   * @throws {HauzAPIError} `1001` perfil não existe, `1003` não são amigos ou o perfil não aceita.
   */
  async sendAcknowledgment(username: string, message: string): Promise<Acknowledgment> {
    const { min, max } = Limits.Acknowledgment
    if (message.length < min || message.length > max) throw new HauzValidationError(`\`message\` deve ter de ${min} a ${max} caracteres.`)
    return mapAcknowledgment(this.client, await this.rest.post(`/profiles/${enc(username)}/acknowledgments`, { message }))
  }

  /**
   * Comenta num reconhecimento aprovado.
   * @throws {HauzAPIError} `1003` não são amigos ou o perfil não aceita, `1004` não existe ou não foi aprovado.
   */
  async commentAcknowledgment(username: string, id: SnowflakeResolvable, content: string) {
    const { min, max } = Limits.Acknowledgment
    if (content.length < min || content.length > max) throw new HauzValidationError(`\`content\` deve ter de ${min} a ${max} caracteres.`)
    const raw = await this.rest.post<any>(`/profiles/${enc(username)}/acknowledgments/${pathId(id)}/comment`, { content })
    return { ...camelize<any>(raw), author: new Profile(this.client, raw.author) } as {
      id: Snowflake
      author: Profile
      content: string
      createdAt: Date
    }
  }

  /** Bloqueia um perfil. */
  async block(username: string): Promise<void> {
    await this.rest.post(`/profiles/${enc(username)}/block`)
  }
  /** Desbloqueia. */
  async unblock(username: string): Promise<void> {
    await this.rest.delete(`/profiles/${enc(username)}/block`)
  }

  /**
   * Denuncia um perfil.
   * @throws {HauzAPIError} `1002` já existe denúncia em aberto.
   */
  async report(username: string, reason: ReportReason, details?: string): Promise<void> {
    checkReport(reason, details)
    await this.rest.post(`/profiles/${enc(username)}/report`, clean({ reason, details }))
  }
}
