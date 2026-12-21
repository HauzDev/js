import { HauzValidationError } from "../errors"
import { RulesBuilder, toISO, type EventBuilder, type EventData, type RuleData } from "../builders"
import type { Client } from "../client/Client"
import { Channel, type ChannelPermissionOverrides, type PermissionOverride } from "../structures/Channel"
import type { Community } from "../structures/Community"
import { App } from "../structures/App"
import { Member } from "../structures/Member"
import { Post } from "../structures/Post"
import { Profile } from "../structures/Profile"
import { Role } from "../structures/Role"
import { ChannelType, Limits, type CommunityVisibility, type ReportStatus } from "../util/Constants"
import { Collection } from "../util/Collection"
import { camelize, intId, pathId, type Snowflake, type SnowflakeResolvable } from "../util/json"
import { checkReason, clean, pageQuery, requireAtLeastOne, type PageOptions } from "./shared"

const enc = encodeURIComponent

/** Base dos gerenciadores presos a uma comunidade. */
abstract class CommunityScoped {
  constructor(
    readonly client: Client,
    readonly community: Community,
  ) {}
  protected get base(): string {
    return `/communities/${enc(this.community.name)}`
  }
  protected get rest() {
    return this.client.rest
  }
}

/** Opções de {@link Community.edit}. Envie ao menos um campo. */
export interface CommunityEditOptions {
  /** Novo nome (exige *Admin*). Depois de renomear, as rotas usam o novo nome. */
  name?: string
  /** Até 700 bytes; vazia apaga (exige *Gerenciar comunidade*). */
  description?: string
  /** `PUBLIC`, `AUTHED` ou `PRIVATE` (exige *Admin*). */
  visibility?: CommunityVisibility
}

/** Barra lateral da comunidade. */
export interface Sidebar {
  total: number
  online: number
  onlyOnline: boolean
  members: Array<{ profile: Profile; joinedAt: Date; presence: string }>
  hoistedRoles: Role[]
}

// ---------------------------------------------------------------- Canais

/** Opções de {@link ChannelManager.create}. */
export interface ChannelCreateOptions {
  name: string
  /** `1` fórum, `2` categoria, `3` link (veja {@link ChannelType}). */
  type: ChannelType
  /** Categoria pai (não vale para `type` 2). */
  parentId?: SnowflakeResolvable
  /** Destino, só em canais de link. */
  url?: string
}

/** Opções de {@link ChannelManager.move}. */
export interface ChannelMoveOptions {
  channelId: SnowflakeResolvable
  /** Fica antes deste. */
  beforeId?: SnowflakeResolvable
  /** Fica depois deste. */
  afterId?: SnowflakeResolvable
  /** Nova categoria. */
  parentId?: SnowflakeResolvable
  /** `true` tira da categoria. */
  root?: boolean
}

/** Alvo e máscaras de {@link ChannelManager.setPermission}. */
export interface PermissionOverrideOptions {
  /** Cargo alvo (ou `profileId`). */
  roleId?: SnowflakeResolvable
  /** Perfil alvo (no lugar de `roleId`). */
  profileId?: SnowflakeResolvable
  /** Máscara de permissões permitidas. */
  allowed?: number
  /** Máscara de permissões negadas. */
  denied?: number
}

/** Canais de uma comunidade. Acesso: `community.channels`. */
export class ChannelManager extends CommunityScoped {
  private make(raw: unknown): Channel {
    return new Channel(this.client, raw, this.community.name)
  }

  /**
   * Canais que o app pode ver.
   * @throws {HauzAPIError} `9` comunidade inexistente.
   */
  async list(): Promise<Collection<Snowflake, Channel>> {
    const raw = await this.rest.get<any[]>(`${this.base}/channels`)
    return new Collection(raw.map((r) => [String(r.id), this.make(r)]))
  }

  /**
   * Um canal.
   * @throws {HauzAPIError} `1001` canal não existe ou o app não pode vê-lo.
   */
  async fetch(id: SnowflakeResolvable): Promise<Channel> {
    return this.make(await this.rest.get(`${this.base}/channels/${pathId(id)}`))
  }

  /**
   * Cria um canal ou categoria. Exige *Gerenciar canais* (e também na categoria pai).
   * @throws {HauzAPIError} `9`, `14`, `18`.
   */
  async create(options: ChannelCreateOptions): Promise<Channel> {
    if (!options.name) throw new HauzValidationError("`name` é obrigatório.")
    if (![1, 2, 3].includes(options.type)) throw new HauzValidationError("`type` deve ser 1 (fórum), 2 (categoria) ou 3 (link).")
    if (options.type === ChannelType.Category && options.parentId !== undefined)
      throw new HauzValidationError("Categorias não aceitam `parentId`.")
    if (options.url !== undefined && options.type !== ChannelType.Link)
      throw new HauzValidationError("`url` só vale em canais de link (type 3).")
    const body = clean({
      name: options.name,
      type: options.type,
      parent_id: options.parentId !== undefined ? intId(options.parentId, "parentId") : undefined,
      url: options.url,
    })
    return this.make(await this.rest.post(`${this.base}/channels`, body))
  }

  /**
   * Muda um canal ou categoria de lugar. Exige *Gerenciar canais*.
   * @throws {HauzAPIError} `5` combinação inválida, `1001` canal não existe, `9`, `14`, `18`.
   */
  async move(options: ChannelMoveOptions): Promise<void> {
    await this.rest.patch(
      `${this.base}/channels`,
      clean({
        channel_id: intId(options.channelId, "channelId"),
        before_id: options.beforeId !== undefined ? intId(options.beforeId, "beforeId") : undefined,
        after_id: options.afterId !== undefined ? intId(options.afterId, "afterId") : undefined,
        parent_id: options.parentId !== undefined ? intId(options.parentId, "parentId") : undefined,
        root: options.root,
      }),
    )
  }

  /**
   * Renomeia ou muda a categoria do canal. Exige *Gerenciar canais*.
   * @throws {HauzAPIError} `9`, `14`, `18`.
   */
  async edit(id: SnowflakeResolvable, options: { name?: string; parentId?: SnowflakeResolvable }): Promise<Channel> {
    requireAtLeastOne(options)
    const body = clean({
      name: options.name,
      parent_id: options.parentId !== undefined ? intId(options.parentId, "parentId") : undefined,
    })
    return this.make(await this.rest.patch(`${this.base}/channels/${pathId(id)}`, body))
  }

  /** Apaga o canal. Exige *Gerenciar canais*. @throws {HauzAPIError} `9`, `14`, `18`. */
  async delete(id: SnowflakeResolvable): Promise<void> {
    await this.rest.delete(`${this.base}/channels/${pathId(id)}`)
  }

  /**
   * Overrides de permissão do canal, por cargo e por membro.
   * Exige *Gerenciar canais* no canal.
   */
  async fetchPermissions(id: SnowflakeResolvable): Promise<ChannelPermissionOverrides> {
    const raw = await this.rest.get<any>(`${this.base}/channels/${pathId(id)}/permissions`)
    const c = camelize<any>(raw)
    return {
      rolePermissions: (c.rolePermissions ?? []) as PermissionOverride[],
      memberPermissions: (c.memberPermissions ?? []) as PermissionOverride[],
    }
  }

  /**
   * Define o override de **um** cargo ou membro. Só pode conceder permissões que o app tem,
   * e não pode negar as dele; o alvo precisa estar abaixo do app na hierarquia.
   * Com `allowed` e `denied` iguais a `0`, o override é removido e devolve `null`.
   */
  async setPermission(
    id: SnowflakeResolvable,
    options: PermissionOverrideOptions,
  ): Promise<{ allowedPerms: number; deniedPerms: number } | null> {
    if ((options.roleId === undefined) === (options.profileId === undefined))
      throw new HauzValidationError("Informe exatamente um entre `roleId` e `profileId`.")
    const raw = await this.rest.patch<any>(
      `${this.base}/channels/${pathId(id)}/permissions`,
      clean({
        role_id: options.roleId !== undefined ? intId(options.roleId, "roleId") : undefined,
        profile_id: options.profileId !== undefined ? intId(options.profileId, "profileId") : undefined,
        allowed_perms: options.allowed,
        denied_perms: options.denied,
      }),
    )
    return raw ? camelize(raw) : null
  }

  /** Remove o override (atalho de `setPermission` com `0/0`). */
  async clearPermission(id: SnowflakeResolvable, target: { roleId?: SnowflakeResolvable; profileId?: SnowflakeResolvable }): Promise<void> {
    await this.setPermission(id, { ...target, allowed: 0, denied: 0 })
  }

  /**
   * Feed de um canal. `page=0` começa do topo; as próximas continuam sem repetir
   * (o servidor guarda o que já veio por 6 h). Uma página pode vir com menos itens
   * que `limit`; vazia: acabou.
   * @throws {HauzAPIError} `1001` canal não existe ou não visível.
   */
  async fetchFeed(id: SnowflakeResolvable, options?: PageOptions): Promise<Post[]> {
    const raw = await this.rest.get<any[]>(`${this.base}/channels/${pathId(id)}/feed`, pageQuery(options))
    return raw.map((r) => new Post(this.client, r, this.community.name))
  }

  /** Marca um canal como lido. @throws {HauzAPIError} `1001`. */
  async markSeen(id: SnowflakeResolvable): Promise<void> {
    await this.rest.post(`${this.base}/channels/${pathId(id)}/seen`)
  }
}

// ---------------------------------------------------------------- Cargos

/** Opções de {@link RoleManager.create}. */
export interface RoleCreateOptions {
  name: string
  /** 1 a 253 (menor = mais alto). Precisa ficar abaixo do cargo mais alto do app. */
  position: number
  /** Máscara de permissões; não pode ter permissões que o app não tem. */
  permissions?: number
  /** Cor RGB (inteiro, ex.: `0xff0000`). */
  color?: number
  /** Mostra num grupo próprio na lista de membros. */
  hoist?: boolean
}

/** Opções de {@link RoleManager.edit} (envie ao menos uma). */
export type RoleEditOptions = Partial<RoleCreateOptions>

/** Cargos de uma comunidade. Acesso: `community.roles`. */
export class RoleManager extends CommunityScoped {
  private make(raw: unknown): Role {
    return new Role(this.client, raw, this.community.name)
  }

  /** Cargos da comunidade. */
  async list(): Promise<Collection<Snowflake, Role>> {
    const raw = await this.rest.get<any[]>(`${this.base}/roles`)
    return new Collection(raw.map((r) => [String(r.id), this.make(r)]))
  }

  /**
   * Cria um cargo. Exige *Gerenciar cargos*.
   * @throws {HauzAPIError} `9`, `14`, `18`.
   */
  async create(options: RoleCreateOptions): Promise<Role> {
    if (!options.name) throw new HauzValidationError("`name` é obrigatório.")
    if (!Number.isInteger(options.position) || options.position < 1 || options.position > 253)
      throw new HauzValidationError("`position` deve estar entre 1 e 253.")
    return this.make(await this.rest.post(`${this.base}/roles`, clean({ ...options })))
  }

  /**
   * Edita um cargo. Cargos de dono não mudam; nos de membro (254) e convidado (255)
   * só `permissions` muda; cargos protegidos de app não podem ser editados.
   * Exige *Gerenciar cargos*.
   */
  async edit(id: SnowflakeResolvable, options: RoleEditOptions): Promise<Role> {
    requireAtLeastOne(options)
    return this.make(await this.rest.patch(`${this.base}/roles/${pathId(id)}`, clean({ ...options })))
  }

  /** Apaga um cargo (reservados e protegidos de app não). Exige *Gerenciar cargos*. */
  async delete(id: SnowflakeResolvable): Promise<void> {
    await this.rest.delete(`${this.base}/roles/${pathId(id)}`)
  }
}

// ---------------------------------------------------------------- Membros

/** Membros de uma comunidade. Acesso: `community.members`. */
export class MemberManager extends CommunityScoped {
  /** Membros (lista vazia se o app não tem acesso). Chave: username. */
  async list(options?: PageOptions): Promise<Collection<string, Member>> {
    const raw = await this.rest.get<any[]>(`${this.base}/members`, pageQuery(options))
    return new Collection(raw.map((r) => [r.profile.username as string, new Member(this.client, r, this.community.name)]))
  }

  /**
   * Dá um cargo a um membro ativo. O cargo precisa estar abaixo do cargo mais alto do app;
   * cargo de dono e cargo protegido de app não podem ser dados. Exige *Gerenciar cargos*.
   */
  async addRole(username: string, roleId: SnowflakeResolvable): Promise<void> {
    await this.rest.post(`${this.base}/members/${enc(username)}/roles`, { role_id: intId(roleId, "roleId") })
  }

  /**
   * Tira um cargo de um membro (mesmas regras). O app não pode tirar de si um cargo que
   * seja o único a conceder alguma permissão dele. Exige *Gerenciar cargos*.
   */
  async removeRole(username: string, roleId: SnowflakeResolvable): Promise<void> {
    await this.rest.delete(`${this.base}/members/${enc(username)}/roles`, { role_id: intId(roleId, "roleId") })
  }
}

// ---------------------------------------------------------------- Moderação

/** Banimento. */
export interface Ban {
  profile: Profile
  reason?: string
  /** `null` = permanente. */
  bannedUntil: Date | null
}

/** Pedido de entrada em comunidade privada. */
export interface JoinRequest {
  profile: Profile
  joinedAt: Date
}

/** Denúncia de postagem na fila da comunidade. */
export interface CommunityReport {
  id: Snowflake
  targetType: string
  postId: Snowflake
  reason: string
  details?: string
  status: ReportStatus
  communityStatus: ReportStatus
  post?: Post
  createdAt: Date
}

/** Entrada da auditoria. */
export interface AuditLogEntry {
  id: Snowflake
  actionFlag: number
  action: string
  /** JSON bruto. */
  metadata: string
  /** `metadata` já interpretado (`null` se não for JSON válido). */
  data: unknown
  author: Profile
  createdAt: Date
}

/** Moderação da comunidade. Acesso: `community.moderation`. */
export class ModerationManager extends CommunityScoped {
  private userAction(action: string, username: string, body?: Record<string, unknown>): Promise<unknown> {
    return this.rest.post(`${this.base}/mod/user/${enc(username)}/${action}`, body)
  }

  /** Oculta uma postagem da comunidade. Exige *Apagar postagens de outros*. */
  async hidePost(postId: SnowflakeResolvable): Promise<void> {
    await this.rest.delete(`${this.base}/mod/post/${pathId(postId)}`)
  }
  /** Restaura uma postagem ocultada pela comunidade (não as apagadas pelo autor ou pela plataforma). */
  async restorePost(postId: SnowflakeResolvable): Promise<void> {
    await this.rest.post(`${this.base}/mod/post/${pathId(postId)}/restore`)
  }

  /**
   * Bane (permanente). Só atinge quem está abaixo do app na hierarquia; o dono nunca é alvo.
   * Fica na auditoria. Exige *Gerenciar membros*.
   * @throws {HauzAPIError} `1001` perfil não existe ou é o próprio app.
   */
  async ban(username: string, reason?: string): Promise<void> {
    checkReason(reason)
    await this.userAction("ban", username, clean({ reason }))
  }
  /** Tira o banimento; a pessoa precisa entrar de novo. */
  async unban(username: string, reason?: string): Promise<void> {
    checkReason(reason)
    await this.userAction("unban", username, clean({ reason }))
  }
  /** Tira da comunidade. */
  async kick(username: string, reason?: string): Promise<void> {
    checkReason(reason)
    await this.userAction("kick", username, clean({ reason }))
  }
  /** Impede de interagir por `durationMinutes` (1 a 525600). */
  async mute(username: string, durationMinutes: number, reason?: string): Promise<void> {
    checkReason(reason)
    const { min, max } = Limits.MuteMinutes
    if (!Number.isInteger(durationMinutes) || durationMinutes < min || durationMinutes > max)
      throw new HauzValidationError(`\`durationMinutes\` deve estar entre ${min} e ${max}.`)
    await this.userAction("mute", username, clean({ duration_minutes: durationMinutes, reason }))
  }
  /** Tira o mute. */
  async unmute(username: string, reason?: string): Promise<void> {
    checkReason(reason)
    await this.userAction("unmute", username, clean({ reason }))
  }

  /** Banidos. Exige *Gerenciar membros*. */
  async fetchBans(options?: PageOptions): Promise<Ban[]> {
    const raw = await this.rest.get<any[]>(`${this.base}/mod/bans`, pageQuery(options))
    return raw.map((r) => ({ ...camelize<any>(r), profile: new Profile(this.client, r.profile) }))
  }

  /** Pedidos para entrar em comunidade privada. Exige *Gerenciar membros*. */
  async fetchRequests(options?: PageOptions): Promise<JoinRequest[]> {
    const raw = await this.rest.get<any[]>(`${this.base}/mod/requests`, pageQuery(options))
    return raw.map((r) => ({ ...camelize<any>(r), profile: new Profile(this.client, r.profile) }))
  }
  /** Aprova um pedido de entrada. @throws {HauzAPIError} `1001` não há pedido desse perfil. */
  async approveRequest(username: string): Promise<void> {
    await this.rest.post(`${this.base}/mod/requests/${enc(username)}/approve`)
  }
  /** Recusa um pedido de entrada. @throws {HauzAPIError} `1001`. */
  async rejectRequest(username: string): Promise<void> {
    await this.rest.post(`${this.base}/mod/requests/${enc(username)}/reject`)
  }

  /**
   * Denúncias de postagens da comunidade (sem mostrar quem denunciou). Fila separada da
   * plataforma. Exige *Apagar postagens de outros*.
   */
  async fetchReports(options?: PageOptions & { status?: ReportStatus }): Promise<CommunityReport[]> {
    const raw = await this.rest.get<any[]>(`${this.base}/mod/reports`, { ...pageQuery(options), status: options?.status })
    return raw.map((r) => {
      const c = camelize<any>(r)
      if (r.post) c.post = new Post(this.client, r.post, this.community.name)
      return c
    })
  }
  /** Trata uma denúncia (não a tira da fila da plataforma). */
  async resolveReport(id: SnowflakeResolvable, status: "RESOLVED" | "DISMISSED", note?: string): Promise<void> {
    if (status !== "RESOLVED" && status !== "DISMISSED") throw new HauzValidationError("`status` deve ser RESOLVED ou DISMISSED.")
    await this.rest.patch(`${this.base}/mod/reports/${pathId(id)}`, clean({ status, note }))
  }

  /** Auditoria, do mais recente para o mais antigo. Exige *Ver auditoria*. */
  async fetchAuditLogs(options?: PageOptions): Promise<AuditLogEntry[]> {
    const raw = await this.rest.get<any[]>(`${this.base}/audit-logs`, pageQuery(options))
    return raw.map((r) => {
      let data: unknown = null
      try {
        data = JSON.parse(r.metadata)
      } catch {}
      return { ...camelize<any>(r), data, author: new Profile(this.client, r.author) }
    })
  }
}

// ---------------------------------------------------------------- Regras

/** Estado das regras de um escopo. */
export interface RulesState {
  rules: RuleData[]
  version: number
  accepted: boolean
}

/** Regras da comunidade e de canais. Acesso: `community.rules`. */
export class RuleManager extends CommunityScoped {
  /**
   * Regras da comunidade e (opcional) de um canal, com o estado de aceite do app.
   * @throws {HauzAPIError} `1001` canal não existe.
   */
  async fetch(options?: { channelId?: SnowflakeResolvable }): Promise<{ community: RulesState; channel: RulesState | null }> {
    const raw = await this.rest.get(`${this.base}/rules`, {
      channel_id: options?.channelId !== undefined ? pathId(options.channelId, "channelId") : undefined,
    })
    return camelize(raw)
  }

  /**
   * Define as regras. Cada mudança sobe a versão e obriga a aceitar de novo.
   * Exige *Gerenciar comunidade* (comunidade) ou *Gerenciar canais* no canal.
   */
  async set(rules: RuleData[] | RulesBuilder, options?: { channelId?: SnowflakeResolvable }): Promise<void> {
    const list = rules instanceof RulesBuilder ? rules.toJSON() : rules
    if (!Array.isArray(list)) throw new HauzValidationError("`rules` deve ser uma lista.")
    for (const r of list) if (!r.title) throw new HauzValidationError("Toda regra precisa de `title`.")
    await this.rest.put(
      `${this.base}/rules`,
      clean({ channel_id: options?.channelId !== undefined ? intId(options.channelId, "channelId") : undefined, rules: list }),
    )
  }

  /**
   * Aceita as regras na versão atual.
   * @throws {HauzAPIError} `409` as regras mudaram: leia de novo e aceite a nova versão.
   */
  async accept(options: { communityVersion: number; channelVersion?: number; channelId?: SnowflakeResolvable }): Promise<void> {
    await this.rest.post(
      `${this.base}/rules/accept`,
      clean({
        community_version: options.communityVersion,
        channel_version: options.channelVersion,
        channel_id: options.channelId !== undefined ? intId(options.channelId, "channelId") : undefined,
      }),
    )
  }
}

// ---------------------------------------------------------------- Apps instalados

/** Apps instalados na comunidade. Acesso: `community.apps`. */
export class CommunityAppManager extends CommunityScoped {
  /** Apps instalados. Exige *Gerenciar apps*. */
  async list(): Promise<Collection<Snowflake, App>> {
    const raw = await this.rest.get<any[]>(`${this.base}/apps`)
    return new Collection(raw.map((r) => [String(r.id), new App(this.client, r)]))
  }

  /**
   * Instala um app. Se `permissions` não for `0`, só valem as que quem instala também tem
   * e o app ganha um **cargo protegido**. Exige *Gerenciar apps*.
   *
   * @param permissions Máscara dada ao app. Ausente: as que o app pede.
   * @throws {HauzAPIError} `21` limite (20 apps na comunidade, 40 comunidades por app, 130 se verificado),
   * `23` app inexistente/privado, `5` já instalado, `9`, `14`, `18`.
   */
  async install(appId: SnowflakeResolvable, permissions?: number): Promise<void> {
    await this.rest.post(`${this.base}/apps/${pathId(appId, "appId")}`, permissions !== undefined ? { permissions } : undefined)
  }

  /**
   * Desinstala o app (perde o cargo protegido). Exige *Gerenciar apps*.
   * @throws {HauzAPIError} `23` o app não está instalado.
   */
  async uninstall(appId: SnowflakeResolvable): Promise<void> {
    await this.rest.delete(`${this.base}/apps/${pathId(appId, "appId")}`)
  }
}

// ---------------------------------------------------------------- Eventos

/** Valida e converte dados de evento para o corpo da API. */
export function eventBody(data: Partial<EventData>, partial: boolean): Record<string, unknown> {
  const L = Limits
  if (!partial && !data.title) throw new HauzValidationError("`title` é obrigatório.")
  if (!partial && data.startsAt === undefined) throw new HauzValidationError("`startsAt` é obrigatório.")
  if (data.title !== undefined && (data.title.length < 1 || data.title.length > L.EventTitle))
    throw new HauzValidationError(`\`title\` aceita até ${L.EventTitle} caracteres.`)
  if (data.content !== undefined && data.content.length > L.EventContent)
    throw new HauzValidationError(`\`content\` aceita até ${L.EventContent} caracteres.`)
  if (data.location !== undefined && data.location.length > L.EventLocation)
    throw new HauzValidationError(`\`location\` aceita até ${L.EventLocation} caracteres.`)
  let starts: string | undefined
  if (data.startsAt !== undefined) {
    starts = toISO(data.startsAt, "startsAt")
    const t = new Date(starts).getTime()
    if (t <= Date.now()) throw new HauzValidationError("`startsAt` precisa ser no futuro.")
    if (!partial && t > Date.now() + L.EventMaxDaysAhead * 86_400_000)
      throw new HauzValidationError(`\`startsAt\` deve ser em até ${L.EventMaxDaysAhead} dias.`)
  }
  return clean({
    title: data.title,
    content: data.content,
    starts_at: starts,
    location: data.location,
    channel_id: data.channelId !== undefined ? intId(data.channelId, "channelId") : undefined,
  })
}

/** Eventos de uma comunidade. Acesso: `community.events`. */
export class CommunityEventManager extends CommunityScoped {
  /** Eventos ativos (`starts_at` no futuro ou iniciados há menos de 90 dias), em ordem cronológica. */
  async list(options?: PageOptions): Promise<Post[]> {
    const raw = await this.rest.get<any[]>(`${this.base}/events`, pageQuery(options))
    return raw.map((r) => new Post(this.client, r, this.community.name))
  }

  /**
   * Cria um evento. Com `channelId` ele é anunciado (repost) no canal e o app precisa poder
   * postar nele. Exige *Gerenciar eventos*.
   * @throws {HauzAPIError} `1003` campos ou canal inválidos, `14`.
   */
  async create(data: EventData | EventBuilder): Promise<Post> {
    const d = "toJSON" in data ? data.toJSON() : data
    const res = await this.rest.post<{ post: unknown }>(`${this.base}/events`, eventBody(d, false))
    return new Post(this.client, res.post, this.community.name)
  }
}
