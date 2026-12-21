import type { Client } from "../client/Client"
import type { NotificationType } from "../util/Constants"
import type { Snowflake } from "../util/json"
import { Base } from "./Base"
import { Profile } from "./Profile"
import type { Post } from "./Post"

/**
 * Notificação do perfil do app (menções, comentários, curtidas, instalação em comunidade...).
 * Campos extras variam conforme o `type`.
 */
export class Notification extends Base {
  declare id: Snowflake
  declare type: NotificationType
  declare actor?: Profile
  declare postId?: Snowflake
  declare readAt: Date | null
  declare createdAt: Date
  // Campos extras conforme o tipo.
  declare action?: string
  declare reason?: string
  declare note?: string
  declare status?: string
  declare username?: string
  declare title?: string
  declare startsAt?: Date
  declare community?: string
  declare organizationId?: Snowflake

  constructor(client: Client, raw: any) {
    super(client)
    this.assign(raw, ["actor"])
    if (raw.actor) this.actor = new Profile(client, raw.actor)
    this.readAt ??= null
  }

  get read(): boolean {
    return this.readAt !== null
  }

  /** Marca esta notificação como lida. */
  async markRead(): Promise<void> {
    await this.client.user.markNotificationsRead([this.id])
    this.readAt = new Date()
  }

  /** Busca a postagem relacionada (menção, comentário...). */
  fetchPost(): Promise<Post> {
    if (!this.postId) return Promise.reject(new TypeError("Esta notificação não tem postagem."))
    return this.client.posts.fetch(this.postId)
  }
}
