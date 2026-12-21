import type { Client } from "../client/Client"
import type { PostOptions, PostResolvable } from "../builders"
import type { PageOptions } from "../managers/shared"
import type { PostType, ReportReason, VoteType } from "../util/Constants"
import type { Snowflake, SnowflakeResolvable } from "../util/json"
import { Base } from "./Base"
import { Channel } from "./Channel"
import { Community } from "./Community"
import { Profile } from "./Profile"

/** Opção de enquete. `votes` só aparece para quem votou, o autor ou depois do fim. */
export interface PollOption {
  id: Snowflake
  option: string
  votes?: number
}

export interface TextFragment {
  id: Snowflake
  type: "TEXT"
  content: string
}
export interface PollFragment {
  id: Snowflake
  type: "POLL"
  title: string
  endsAt: Date
  options: PollOption[]
  myVote?: Snowflake | null
}
export interface EventFragment {
  id: Snowflake
  type: "EVENT"
  title: string
  content?: string
  startsAt: Date
  location?: string
  attendees: number
}
/** Parte de uma postagem. */
export type Fragment = TextFragment | PollFragment | EventFragment

/** Resultado de uma enquete. */
export interface PollResults {
  fragmentId: Snowflake
  title: string
  ended: boolean
  endsAt: Date
  total: number
  myVote: Snowflake | null
  options: PollOption[]
}

/** Postagem, comentário, repost, citação ou evento. */
export class Post extends Base {
  declare id: Snowflake
  declare title?: string
  declare type: PostType
  declare fragments: Fragment[]
  /** ID da postagem pai (comentários, reposts, citações). */
  declare parentId?: Snowflake
  declare author: Profile
  /** Só em postagens de comunidade. */
  declare community?: Community
  /** Só em postagens de comunidade. */
  declare communityChannel?: Channel
  declare score: number
  declare myVote?: VoteType | null
  declare createdAt: Date
  declare updatedAt: Date

  constructor(client: Client, raw: unknown, communityName?: string) {
    super(client)
    this._patch(raw, communityName)
  }

  /** @internal */
  _patch(raw: any, communityName?: string): this {
    this.assign(raw, ["author", "community", "community_channel"])
    if (raw.author) this.author = new Profile(this.client, raw.author)
    if (raw.community) this.community = new Community(this.client, raw.community)
    else if (communityName && !this.community) this.community = new Community(this.client, { name: communityName })
    if (raw.community_channel) {
      this.communityChannel = new Channel(this.client, raw.community_channel, this.community?.name)
    }
    return this
  }

  /** Texto de todos os fragmentos `TEXT`, unidos por quebra de linha. */
  get content(): string {
    return this.fragments
      .filter((f): f is TextFragment => f.type === "TEXT")
      .map((f) => f.content)
      .join("\n")
  }

  /** Fragmentos de enquete. */
  get polls(): PollFragment[] {
    return this.fragments.filter((f): f is PollFragment => f.type === "POLL")
  }

  /** Fragmento de evento, se for uma postagem de evento. */
  get eventFragment(): EventFragment | undefined {
    return this.fragments.find((f): f is EventFragment => f.type === "EVENT")
  }

  /** `true` se for um comentário (tem `parentId` e não é repost/citação). */
  get isComment(): boolean {
    return this.parentId !== undefined && this.type === "POST"
  }

  /** `true` se foi feita pelo próprio app. */
  get isOwn(): boolean {
    return this.author.username === this.client.user?.username
  }

  /** Link web da postagem. */
  get url(): string {
    return `${this.client.webURL}/posts/${this.id}`
  }

  /** Atualiza esta instância com os dados atuais. */
  async fetch(): Promise<this> {
    return Object.assign(this, await this.client.posts.fetch(this.id, { force: true }))
  }

  /**
   * Responde esta postagem (cria um comentário).
   * Na comunidade, usa o canal da postagem pai.
   */
  reply(content: PostResolvable): Promise<Post> {
    const opts: PostOptions = typeof content === "string" ? { content } : "toJSON" in content ? content.toJSON() : { ...content }
    opts.parentId = this.id
    if (this.community?.name && this.communityChannel && !opts.community) {
      opts.community = this.community.name
      opts.channelId = this.communityChannel.id
    }
    return this.client.posts.create(opts)
  }

  /** Edita (apenas postagens do app, tipo `POST` ou `QUOTE`). */
  async edit(options: Pick<PostOptions, "title" | "content" | "poll" | "data">): Promise<this> {
    return Object.assign(this, await this.client.posts.edit(this.id, options))
  }
  /** Apaga (apenas postagens do app). */
  delete(): Promise<void> {
    return this.client.posts.delete(this.id)
  }
  fetchComments(options?: PageOptions): Promise<Post[]> {
    return this.client.posts.fetchComments(this.id, options)
  }
  repost(target?: { community?: string; channelId?: SnowflakeResolvable }): Promise<Post> {
    return this.client.posts.repost(this.id, target)
  }
  quote(options: PostOptions): Promise<Post> {
    return this.client.posts.quote(this.id, options)
  }
  /** Vota (`UPVOTE`/`DOWNVOTE`). */
  like(type: VoteType = "UPVOTE"): Promise<boolean> {
    return this.client.posts.like(this.id, type)
  }
  changeVote(type: VoteType): Promise<boolean> {
    return this.client.posts.changeVote(this.id, type)
  }
  removeVote(): Promise<boolean> {
    return this.client.posts.removeVote(this.id)
  }
  /** Vota numa opção da enquete. */
  votePoll(fragmentId: SnowflakeResolvable, optionId: SnowflakeResolvable): Promise<void> {
    return this.client.posts.votePoll(this.id, fragmentId, optionId)
  }
  fetchPollResults(fragmentId: SnowflakeResolvable): Promise<PollResults> {
    return this.client.posts.fetchPollResults(this.id, fragmentId)
  }
  report(reason: ReportReason, details?: string): Promise<void> {
    return this.client.posts.report(this.id, reason, details)
  }
  /** Marca como vista (histórico). */
  markSeen(): Promise<void> {
    return this.client.posts.markSeen(this.id)
  }
  /** Moderação: oculta na comunidade (exige *Apagar postagens de outros*). */
  hide(): Promise<void> {
    return this.requireCommunity().moderation.hidePost(this.id)
  }
  /** Moderação: restaura uma postagem ocultada pela comunidade. */
  restore(): Promise<void> {
    return this.requireCommunity().moderation.restorePost(this.id)
  }

  private requireCommunity(): Community {
    if (!this.community) throw new TypeError("Esta postagem não é de uma comunidade.")
    return this.community
  }

  override toString(): string {
    return this.content
  }
}
