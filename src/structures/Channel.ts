import type { Client } from "../client/Client"
import type { PostResolvable } from "../builders"
import type { PageOptions } from "../managers/shared"
import { PermissionsBitField, type ChannelType } from "../util/Constants"
import type { Snowflake, SnowflakeResolvable } from "../util/json"
import { Base } from "./Base"
import type { Community } from "./Community"
import type { Post } from "./Post"
import type { Role } from "./Role"

/** Override de permissão de um cargo ou membro num canal. */
export interface PermissionOverride {
  allowedPerms: number
  deniedPerms: number
  communityRole?: Role | Record<string, unknown>
  communityMember?: Record<string, unknown>
  communityChannel?: Record<string, unknown>
}

/** Overrides de um canal. */
export interface ChannelPermissionOverrides {
  rolePermissions: PermissionOverride[]
  memberPermissions: PermissionOverride[]
}

/** Canal (fórum), categoria ou canal de link de uma comunidade. */
export class Channel extends Base {
  declare id: Snowflake
  declare type: ChannelType
  declare name: string
  declare parentId?: Snowflake | null
  /** Permissões **efetivas** do app no canal (máscara). */
  declare permissions?: number
  declare position?: number
  /** Destino de canais de link (`type` 3). */
  declare url?: string

  /** Nome da comunidade dona. */
  communityName: string | undefined

  constructor(client: Client, raw: unknown, communityName?: string) {
    super(client)
    this.communityName = communityName
    this._patch(raw)
  }

  /** @internal */
  _patch(raw: unknown): this {
    this.assign(raw)
    return this
  }

  get isForum(): boolean {
    return this.type === 1
  }
  get isCategory(): boolean {
    return this.type === 2
  }
  get isLink(): boolean {
    return this.type === 3
  }

  /** Permissões efetivas do app como {@link PermissionsBitField}. */
  get permissionsField(): PermissionsBitField {
    return new PermissionsBitField(this.permissions ?? 0)
  }

  /** A {@link Community} dona. */
  get community(): Community {
    if (!this.communityName) throw new TypeError("Canal sem comunidade associada.")
    return this.client.communities.resolve(this.communityName)
  }

  /** Cria uma postagem neste canal. */
  send(content: PostResolvable): Promise<Post> {
    const base = typeof content === "string" ? { content } : "toJSON" in content ? content.toJSON() : { ...content }
    return this.client.posts.create({ ...base, community: this.community.name, channelId: this.id })
  }

  fetch(): Promise<Channel> {
    return this.community.channels.fetch(this.id)
  }
  edit(options: { name?: string; parentId?: SnowflakeResolvable }): Promise<Channel> {
    return this.community.channels.edit(this.id, options).then((c) => Object.assign(this, c))
  }
  delete(): Promise<void> {
    return this.community.channels.delete(this.id)
  }
  /** Muda de lugar. @see ChannelManager.move */
  move(options: { beforeId?: SnowflakeResolvable; afterId?: SnowflakeResolvable; parentId?: SnowflakeResolvable; root?: boolean }): Promise<void> {
    return this.community.channels.move({ channelId: this.id, ...options })
  }
  fetchPermissionOverrides(): Promise<ChannelPermissionOverrides> {
    return this.community.channels.fetchPermissions(this.id)
  }
  fetchFeed(options?: PageOptions): Promise<Post[]> {
    return this.community.channels.fetchFeed(this.id, options)
  }
  /** Marca como lido. */
  markSeen(): Promise<void> {
    return this.community.channels.markSeen(this.id)
  }


  override toString(): string {
    return this.name
  }
}
