import type { Client } from "../client/Client"
import type {
  AcknowledgmentsFrom,
  CommentsFrom,
  PresenceStatus,
  ReportReason,
  Verification,
} from "../util/Constants"
import type { Snowflake } from "../util/json"
import type { PageOptions } from "../managers/shared"
import { Base } from "./Base"
import type { Post } from "./Post"

/** Opções de {@link Profile.fetchPosts}. */
export interface ProfilePostsOptions extends PageOptions {
  /** `all` (padrão), `post` ou `comment`. */
  type?: "all" | "post" | "comment"
  /** `all` (padrão), `profile` ou `community`. */
  scope?: "all" | "profile" | "community"
  /** `new` (padrão), `popular`, `views`, `top`, `worst` ou `comments`. */
  sort?: "new" | "popular" | "views" | "top" | "worst" | "comments"
}

/** Item das listas de seguidores, seguindo etc. */
export interface ProfileSummary {
  profileId: Snowflake
  username: string
  name: string
  avatar: string
  verification?: Verification | ""
  isPrivate?: boolean
}

/** Relação entre o app e um perfil (`GET /profiles/:username/following`). */
export interface Relationship {
  /** Apps não seguem ninguém: sempre `null`. */
  youFollow: null | string
  /** Se o perfil segue o app (`accepted`, `pending`...). */
  followsYou: string | null
  friends: boolean
  youMarkedBest: boolean
  theyMarkedBest: boolean
  bestFriends: boolean
}

/** Relação entre dois perfis (só seguimentos aceitos). */
export interface PairRelationship {
  follows: boolean
  followedBy: boolean
  friends: boolean
  bestFriends: boolean
}

/**
 * Perfil de pessoa ou de app. Os campos presentes dependem de onde o perfil
 * veio: o perfil embutido numa postagem traz menos campos que `profiles.fetch()`.
 */
export class Profile extends Base {
  declare username: string
  declare name?: string | null
  declare bio?: string
  declare pronoun?: string
  declare avatar?: string
  declare banner?: string
  declare profileId?: Snowflake
  declare isPrivate?: boolean
  declare commentsFrom?: CommentsFrom
  declare hideFollowRelations?: boolean
  declare acknowledgmentsFrom?: AcknowledgmentsFrom
  declare acknowledgmentCommentsFrom?: AcknowledgmentsFrom
  declare verification?: Verification | ""
  declare affiliatedBy?: string
  /** Presente só em perfis de app. */
  declare appId?: Snowflake | null
  /** `true` em perfis de app (selo **[APP]**). */
  declare isApp?: boolean
  declare followersCount?: number
  declare followingCount?: number
  declare affiliatesCount?: number
  declare reputation?: number
  declare blockedByYou?: boolean
  declare blocksYou?: boolean
  declare presence?: PresenceStatus | string
  declare createdAt?: Date
  declare updatedAt?: Date

  constructor(client: Client, raw: unknown) {
    super(client)
    this._patch(raw)
  }

  /** @internal */
  _patch(raw: unknown): this {
    this.assign(raw)
    return this
  }

  /** `true` se for um app. */
  get bot(): boolean {
    return Boolean(this.isApp || this.appId)
  }

  /** `@username`. */
  override toString(): string {
    return `@${this.username}`
  }

  /** Busca a versão completa do perfil. @see ProfileManager.fetch */
  fetch(): Promise<Profile> {
    return this.client.profiles.fetch(this.username, { force: true })
  }

  /** Postagens do perfil. */
  fetchPosts(options?: ProfilePostsOptions): Promise<Post[]> {
    return this.client.profiles.fetchPosts(this.username, options)
  }
  fetchFollowers(options?: PageOptions): Promise<ProfileSummary[]> {
    return this.client.profiles.fetchFollowers(this.username, options)
  }
  fetchFollows(options?: PageOptions): Promise<ProfileSummary[]> {
    return this.client.profiles.fetchFollows(this.username, options)
  }
  /** Relação do app com este perfil. */
  fetchRelationship(): Promise<Relationship> {
    return this.client.profiles.fetchRelationship(this.username)
  }
  fetchAffiliates(options?: PageOptions): Promise<Array<{ username: string }>> {
    return this.client.profiles.fetchAffiliates(this.username, options)
  }
  /** Bloqueia o perfil. */
  block(): Promise<void> {
    return this.client.profiles.block(this.username)
  }
  unblock(): Promise<void> {
    return this.client.profiles.unblock(this.username)
  }
  /** Denuncia o perfil. */
  report(reason: ReportReason, details?: string): Promise<void> {
    return this.client.profiles.report(this.username, reason, details)
  }
  /** Envia um reconhecimento (fica pendente até o perfil aprovar). */
  sendAcknowledgment(message: string) {
    return this.client.profiles.sendAcknowledgment(this.username, message)
  }
}
