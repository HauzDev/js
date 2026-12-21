import type { Client } from "../client/Client"
import {
  ChannelManager,
  CommunityAppManager,
  CommunityEventManager,
  MemberManager,
  ModerationManager,
  RoleManager,
  RuleManager,
  type CommunityEditOptions,
  type Sidebar,
} from "../managers/CommunityManagers"
import type { PageOptions } from "../managers/shared"
import type { FileResolvable } from "../util/files"
import type { CommunityVisibility } from "../util/Constants"
import type { Snowflake } from "../util/json"
import { ChangeSocket } from "../gateway/ChangeSocket"
import { Base } from "./Base"
import type { Post } from "./Post"

/** Registro de membro do app dentro da comunidade (`me`). */
export interface CommunityMe {
  roles: Snowflake[]
  joinedAt: Date
}

/**
 * Comunidade. Cada instância traz gerenciadores já presos a ela:
 * `channels`, `roles`, `members`, `moderation`, `rules`, `apps` e `events`.
 *
 * Instâncias parciais (só com `name`) vêm de `client.communities.resolve(name)`
 * e de postagens; chame `fetch()` para completar os dados.
 */
export class Community extends Base {
  declare name: string
  declare description?: string
  declare visibility?: CommunityVisibility
  /** Registro do app como membro (só em `GET /communities/:name`). */
  declare me?: CommunityMe

  readonly channels: ChannelManager
  readonly roles: RoleManager
  readonly members: MemberManager
  readonly moderation: ModerationManager
  readonly rules: RuleManager
  readonly apps: CommunityAppManager
  readonly events: CommunityEventManager

  constructor(client: Client, raw: unknown) {
    super(client)
    this._patch(raw)
    this.channels = new ChannelManager(client, this)
    this.roles = new RoleManager(client, this)
    this.members = new MemberManager(client, this)
    this.moderation = new ModerationManager(client, this)
    this.rules = new RuleManager(client, this)
    this.apps = new CommunityAppManager(client, this)
    this.events = new CommunityEventManager(client, this)
  }

  /** @internal */
  _patch(raw: unknown): this {
    this.assign(raw)
    return this
  }

  /** Link web da comunidade. */
  get url(): string {
    return `${this.client.webURL}/c/${this.name}`
  }

  /** Atualiza esta instância com os dados do servidor. */
  async fetch(): Promise<this> {
    return this._patch(await this.client.communities.fetchRaw(this.name))
  }

  /** Muda nome, descrição e/ou visibilidade. Depois de renomear, `this.name` é atualizado. */
  async edit(options: CommunityEditOptions): Promise<this> {
    const raw = await this.client.communities.editRaw(this.name, options)
    return this._patch(raw)
  }

  /** O app sai da comunidade (desinstala e apaga o cargo protegido). */
  leave(): Promise<void> {
    return this.client.communities.leave(this.name)
  }
  /** Troca o avatar (exige *Gerenciar comunidade*). @returns a chave da imagem. */
  setAvatar(file: FileResolvable, contentType?: string): Promise<string> {
    return this.client.communities.setAvatar(this.name, file, contentType)
  }
  /** Troca o banner (exige *Gerenciar comunidade*). @returns a chave da imagem. */
  setBanner(file: FileResolvable, contentType?: string): Promise<string> {
    return this.client.communities.setBanner(this.name, file, contentType)
  }
  fetchSidebar(options?: { channelId?: Snowflake | number }): Promise<Sidebar> {
    return this.client.communities.fetchSidebar(this.name, options)
  }
  /** Marca todos os canais visíveis como lidos. */
  markSeen(): Promise<void> {
    return this.client.communities.markSeen(this.name)
  }
  /** Feed geral da comunidade. */
  fetchFeed(options?: PageOptions): Promise<Post[]> {
    return this.client.communities.fetchFeed(this.name, options)
  }

  /**
   * Abre o WebSocket de avisos da comunidade (`community`, `channels`, `roles`,
   * `members`, `presence`). Ele **não traz dados**: busque de novo pela API.
   *
   * @example
   * const watcher = await community.watch()
   * watcher.on("changed", (kind) => kind === "members" && community.members.fetch())
   */
  watch(): Promise<ChangeSocket> {
    return ChangeSocket.open(this.client, `/communities/${encodeURIComponent(this.name)}/ws`)
  }

  override toString(): string {
    return this.name
  }
}
