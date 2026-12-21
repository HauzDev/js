import { HauzValidationError } from "../errors"
import type { Client } from "../client/Client"
import { Community } from "../structures/Community"
import { Post } from "../structures/Post"
import { Profile } from "../structures/Profile"
import { Role } from "../structures/Role"
import { Limits, type CommunityVisibility } from "../util/Constants"
import { Collection } from "../util/Collection"
import { resolveFile, type FileResolvable } from "../util/files"
import { camelize, pathId, type SnowflakeResolvable } from "../util/json"
import { checkSearchQuery, clean, pageQuery, requireAtLeastOne, type PageOptions } from "./shared"
import type { CommunityEditOptions, Sidebar } from "./CommunityManagers"

const enc = encodeURIComponent

/**
 * Comunidades do app. Acesso: `client.communities`.
 * O app só enxerga as comunidades em que está instalado.
 */
export class CommunityManager {
  /** Comunidades já vistas nesta sessão (preenchido por `list`, `fetch` e `resolve`). */
  readonly cache = new Collection<string, Community>()

  constructor(readonly client: Client) {}
  private get rest() {
    return this.client.rest
  }

  /**
   * Devolve uma {@link Community} **sem chamar a API** (só com o nome). Use para acessar
   * `channels`, `roles`, etc. direto. Chame `.fetch()` nela para completar os dados.
   */
  resolve(name: string | Community): Community {
    if (name instanceof Community) return name
    let c = this.cache.get(name)
    if (!c) {
      c = new Community(this.client, { name })
      this.cache.set(name, c)
    }
    return c
  }

  private upsert(raw: any): Community {
    const c = this.resolve(raw.name)
    return c._patch(raw)
  }

  /**
   * Comunidades onde o app está instalado, na ordem definida por {@link reorder}.
   * As nunca ordenadas vêm no fim, por data de entrada.
   */
  async list(): Promise<Collection<string, Community>> {
    const raw = await this.rest.get<any[]>("/communities")
    return new Collection(raw.map((r): [string, Community] => [r.name, this.upsert(r)]))
  }

  /**
   * Move uma comunidade da lista para antes ou depois de outra. Envie só um entre `before` e `after`.
   * @throws {HauzAPIError} `400` before/after juntos ou nenhum, ou a mesma comunidade; `404` não está na lista.
   */
  async reorder(options: { community: string; before?: string; after?: string }): Promise<void> {
    if ((options.before === undefined) === (options.after === undefined))
      throw new HauzValidationError("Informe exatamente um entre `before` e `after`.")
    await this.rest.patch("/communities", clean({ ...options }))
  }

  /**
   * Pesquisa comunidades por nome ou descrição (resultado filtrado pelas comunidades em que o app está instalado).
   * @param query 1 a 100 caracteres.
   * @param limit 1 a 50 (padrão 20).
   * @throws {HauzAPIError} `5` `q` ou `limit` inválido.
   */
  async search(query: string, limit?: number): Promise<Community[]> {
    checkSearchQuery(query)
    if (limit !== undefined && (limit < 1 || limit > 50)) throw new HauzValidationError("`limit` deve estar entre 1 e 50.")
    const raw = await this.rest.get<any[]>("/communities/search", { q: query, limit })
    return raw.map((r) => this.upsert(r))
  }

  /** @internal */
  fetchRaw(name: string): Promise<any> {
    return this.rest.get(`/communities/${enc(name)}`)
  }

  /**
   * Dados da comunidade e o registro de membro do app (`me`).
   * @throws {HauzAPIError} `9` comunidade inexistente.
   */
  async fetch(name: string): Promise<Community> {
    return this.upsert(await this.fetchRaw(name))
  }

  /** @internal */
  async editRaw(name: string, options: CommunityEditOptions): Promise<any> {
    requireAtLeastOne(options)
    if (options.description !== undefined && Buffer.byteLength(options.description) > Limits.CommunityDescriptionBytes)
      throw new HauzValidationError(`A descrição aceita no máximo ${Limits.CommunityDescriptionBytes} bytes.`)
    const raw = await this.rest.patch<any>(`/communities/${enc(name)}`, clean({ ...options }))
    if (options.name && options.name !== name) {
      const c = this.cache.get(name)
      this.cache.delete(name)
      if (c) this.cache.set(options.name, c)
    }
    return raw
  }

  /**
   * Muda nome, descrição e/ou visibilidade. Exige *Gerenciar comunidade* (descrição) ou *Admin*
   * (nome e visibilidade). Deixar de ser `PRIVATE` aceita os pedidos de entrada pendentes.
   * @throws {HauzAPIError} `1001` nome em uso ou reservado, `9`, `14`, `18`.
   */
  async edit(name: string, options: CommunityEditOptions): Promise<Community> {
    return this.resolve(options.name ?? name)._patch(await this.editRaw(name, options))
  }

  /**
   * O app sai da comunidade (desinstala e apaga o cargo protegido).
   * @throws {HauzAPIError} `9`.
   */
  async leave(name: string): Promise<void> {
    await this.rest.post(`/communities/${enc(name)}/leave`)
    this.cache.delete(name)
  }

  /** Troca o avatar. Exige *Gerenciar comunidade*. @returns a chave da imagem. */
  async setAvatar(name: string, file: FileResolvable, contentType?: string): Promise<string> {
    const f = await resolveFile(file, contentType)
    return (await this.rest.request<{ avatar: string }>({ method: "PUT", path: `/communities/${enc(name)}/avatar`, file: f })).avatar
  }

  /** Troca o banner. Exige *Gerenciar comunidade*. @returns a chave da imagem. */
  async setBanner(name: string, file: FileResolvable, contentType?: string): Promise<string> {
    const f = await resolveFile(file, contentType)
    return (await this.rest.request<{ banner: string }>({ method: "PUT", path: `/communities/${enc(name)}/banner`, file: f })).banner
  }

  /**
   * Contadores e lista de membros da barra lateral.
   * @throws {HauzAPIError} `14` não vê nenhum canal (ou o canal pedido).
   */
  async fetchSidebar(name: string, options?: { channelId?: SnowflakeResolvable }): Promise<Sidebar> {
    const raw = await this.rest.get<any>(`/communities/${enc(name)}/sidebar`, {
      channel_id: options?.channelId !== undefined ? pathId(options.channelId, "channelId") : undefined,
    })
    const c = camelize<any>(raw)
    c.members = (raw.members ?? []).map((m: any) => ({ ...camelize<any>(m), profile: new Profile(this.client, m.profile) }))
    c.hoistedRoles = (raw.hoisted_roles ?? []).map((r: any) => new Role(this.client, r, name))
    return c
  }

  /** Marca como lidos todos os canais que o app vê. */
  async markSeen(name: string): Promise<void> {
    await this.rest.post(`/communities/${enc(name)}/seen`)
  }

  /**
   * Feed geral da comunidade (canais que o app vê). `page=0` começa do topo; as próximas continuam
   * sem repetir.
   * @throws {HauzAPIError} `9`.
   */
  async fetchFeed(name: string, options?: PageOptions): Promise<Post[]> {
    const raw = await this.rest.get<any[]>(`/communities/${enc(name)}/feed`, pageQuery(options))
    return raw.map((r) => new Post(this.client, r, name))
  }
}
