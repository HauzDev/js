import {
  buildFragments,
  checkPostTitle,
  resolvePostOptions,
  type PostOptions,
  type PostResolvable,
} from "../builders"
import { HauzValidationError } from "../errors"
import type { Client } from "../client/Client"
import { Post, type PollResults } from "../structures/Post"
import { Cache } from "../util/Cache"
import { Limits, ReportReason, type VoteType } from "../util/Constants"
import { camelize, intId, pathId, type SnowflakeResolvable } from "../util/json"
import { checkReport } from "./ProfileManager"
import { clean, pageQuery, requireAtLeastOne, type PageOptions } from "./shared"

/** Destino de repost/citação. Sem `community`, vai para o perfil do app. */
export interface PostTarget {
  community?: string
  channelId?: SnowflakeResolvable
}

function checkTarget(t?: PostTarget): void {
  if (t?.community && t.channelId === undefined) throw new HauzValidationError("`channelId` é obrigatório junto de `community`.")
}

function checkVote(type: string): void {
  if (type !== "UPVOTE" && type !== "DOWNVOTE") throw new HauzValidationError("`type` deve ser UPVOTE ou DOWNVOTE.")
}

/**
 * Postagens, comentários, votos e enquetes. Acesso: `client.posts`.
 *
 * O app só posta no próprio perfil e em comunidades que o instalaram.
 */
export class PostManager {
  /** Postagens já vistas (por `fetch`, gateway e `fetchComments`). */
  readonly cache: Cache<string, Post>

  constructor(readonly client: Client) {
    this.cache = new Cache(client.options?.cache || undefined)
  }

  /** Guarda no cache e devolve a postagem. */
  _cache(post: Post): Post {
    if (this.client.options.cache !== false) this.cache.set(String(post.id), post)
    return post
  }
  private get rest() {
    return this.client.rest
  }

  /**
   * Cria uma postagem ou um comentário (com `parentId`). Eventos são criados em
   * `community.events.create()`.
   *
   * @example
   * await client.posts.create("Olá, Hauz!")
   * await client.posts.create({ content: "Oi", community: "sala", channelId: 77 })
   * await client.posts.create({ poll: new PollBuilder().setTitle("?").addOptions("A", "B") })
   *
   * @throws {HauzValidationError} antes de enviar, se violar os limites.
   * @throws {HauzAPIError} `1001` dados inválidos, `1002` >5000 caracteres, `1003` autor do pai não aceita
   * comentários, `1004` comunidade sem channel_id, `10` automoderação, `14` sem permissão no canal,
   * `11` pai inexistente/invisível, `20` o autor bloqueou o app.
   */
  async create(input: PostResolvable): Promise<Post> {
    const o = resolvePostOptions(input)
    checkPostTitle(o.title)
    const data = buildFragments(o)
    if (!data.length) throw new HauzValidationError("A postagem precisa de conteúdo (`content`, `poll` ou `data`).")
    if (o.community && o.channelId === undefined)
      throw new HauzValidationError("Postagem em comunidade exige `channelId` (comentários usam o canal da postagem pai).")
    const body = clean({
      title: o.title,
      data,
      parent_id: o.parentId !== undefined ? intId(o.parentId, "parentId") : undefined,
      community: o.community,
      channel_id: o.channelId !== undefined ? intId(o.channelId, "channelId") : undefined,
    })
    const res = await this.rest.post<{ post: unknown }>("/posts", body)
    return new Post(this.client, res.post, o.community)
  }

  /**
   * Uma postagem. Resultados de enquete ficam ocultos até o app votar.
   * @throws {HauzAPIError} `11` não existe ou o app não pode vê-la.
   */
  async fetch(id: SnowflakeResolvable, options: { force?: boolean } = {}): Promise<Post> {
    if (!options.force) {
      const hit = this.cache.get(String(pathId(id)))
      if (hit) return hit
    }
    return this._cache(new Post(this.client, await this.rest.get(`/posts/${pathId(id)}`)))
  }

  /**
   * Edita uma postagem do app (`POST` ou `QUOTE`). Envie `title`, `data`/`content`/`poll` ou ambos;
   * os fragmentos substituem todos os anteriores.
   * @throws {HauzAPIError} `1001`, `1002`, `1003` tipo não editável, `1004` com enquete só o título muda,
   * `12` a postagem não é do app.
   */
  async edit(id: SnowflakeResolvable, options: Pick<PostOptions, "title" | "content" | "poll" | "data">): Promise<Post> {
    checkPostTitle(options.title)
    const hasFrags = options.content !== undefined || options.poll !== undefined || options.data !== undefined
    requireAtLeastOne({ title: options.title, data: hasFrags ? true : undefined }, "campo (`title`, `content`, `poll` ou `data`)")
    const body = clean({ title: options.title, data: hasFrags ? buildFragments(options) : undefined })
    const res = await this.rest.patch<{ post: unknown }>(`/posts/${pathId(id)}`, body)
    return new Post(this.client, res.post)
  }

  /**
   * Apaga uma postagem do app (eventos de comunidade exigem *Gerenciar eventos*).
   * @throws {HauzAPIError} `1001` não existe, `12` não é do app, `14` sem permissão (eventos).
   */
  async delete(id: SnowflakeResolvable): Promise<void> {
    await this.rest.delete(`/posts/${pathId(id)}`)
  }

  /** Comentários, do mais antigo para o mais novo. */
  async fetchComments(id: SnowflakeResolvable, options?: PageOptions): Promise<Post[]> {
    const raw = await this.rest.get<any[]>(`/posts/${pathId(id)}/comments`, pageQuery(options))
    return raw.map((r) => this._cache(new Post(this.client, r)))
  }

  /**
   * Reposta. Sem `community` vai para o perfil do app; com ela, `channelId` é obrigatório.
   * Postagem de comunidade privada só pode ser repostada na própria comunidade (ou no perfil).
   * @throws {HauzAPIError} `14` sem permissão no canal (repostar de outra comunidade exige
   * *Repostar/citar de outras comunidades*).
   */
  async repost(id: SnowflakeResolvable, target?: PostTarget): Promise<Post> {
    checkTarget(target)
    const body = clean({
      community: target?.community,
      channel_id: target?.channelId !== undefined ? intId(target.channelId, "channelId") : undefined,
    })
    const res = await this.rest.post<{ post: unknown }>(`/posts/${pathId(id)}/repost`, body)
    return new Post(this.client, res.post, target?.community)
  }

  /**
   * Cita uma postagem. Mesmas regras do repost; `EVENT` não é aceito.
   * @throws {HauzAPIError} `1001` dados inválidos, `1002` >5000 caracteres.
   */
  async quote(id: SnowflakeResolvable, options: Pick<PostOptions, "title" | "content" | "poll" | "data" | "community" | "channelId">): Promise<Post> {
    checkPostTitle(options.title)
    checkTarget({ community: options.community, channelId: options.channelId })
    const hasFrags = options.content !== undefined || options.poll !== undefined || options.data !== undefined
    const body = clean({
      title: options.title,
      data: hasFrags ? buildFragments(options) : undefined,
      community: options.community,
      channel_id: options.channelId !== undefined ? intId(options.channelId, "channelId") : undefined,
    })
    const res = await this.rest.post<{ post: unknown }>(`/posts/${pathId(id)}/quote`, body)
    return new Post(this.client, res.post, options.community)
  }

  /**
   * Vota na postagem.
   * @throws {HauzAPIError} `1001` o app já votou.
   */
  async like(id: SnowflakeResolvable, type: VoteType = "UPVOTE"): Promise<boolean> {
    checkVote(type)
    return (await this.rest.post<{ liked: boolean }>(`/posts/${pathId(id)}/like`, { type })).liked
  }

  /**
   * Troca o voto.
   * @throws {HauzAPIError} `1001` o app não votou, `1002` o tipo já era esse.
   */
  async changeVote(id: SnowflakeResolvable, type: VoteType): Promise<boolean> {
    checkVote(type)
    return (await this.rest.patch<{ changed: boolean }>(`/posts/${pathId(id)}/like`, { type })).changed
  }

  /**
   * Remove o voto.
   * @throws {HauzAPIError} `1001` o app não votou.
   */
  async removeVote(id: SnowflakeResolvable): Promise<boolean> {
    return (await this.rest.delete<{ deleted: boolean }>(`/posts/${pathId(id)}/like`)).deleted
  }

  /**
   * Vota numa enquete.
   * @throws {HauzAPIError} `1001` fragmento não existe/não é enquete, `1002` opção não é dessa enquete,
   * `1003` o app já votou, `1004` a enquete já acabou.
   */
  async votePoll(id: SnowflakeResolvable, fragmentId: SnowflakeResolvable, optionId: SnowflakeResolvable): Promise<void> {
    await this.rest.post(`/posts/${pathId(id)}/polls/${pathId(fragmentId, "fragmentId")}/vote`, {
      option_id: intId(optionId, "optionId"),
    })
  }

  /**
   * Resultado de uma enquete. Liberado para quem votou, para o autor e para todos depois que acaba.
   * @throws {HauzAPIError} `1001` fragmento não existe/não é enquete, `1002` resultado ainda oculto.
   */
  async fetchPollResults(id: SnowflakeResolvable, fragmentId: SnowflakeResolvable): Promise<PollResults> {
    return camelize(await this.rest.get(`/posts/${pathId(id)}/polls/${pathId(fragmentId, "fragmentId")}/votes`))
  }

  /**
   * Denuncia uma postagem.
   * @throws {HauzAPIError} `1002` já existe uma denúncia em aberto para esse alvo.
   */
  async report(id: SnowflakeResolvable, reason: ReportReason, details?: string): Promise<void> {
    checkReport(reason, details)
    await this.rest.post(`/posts/${pathId(id)}/report`, clean({ reason, details }))
  }

  /** Marca uma postagem como vista (histórico). */
  async markSeen(id: SnowflakeResolvable): Promise<void> {
    await this.rest.post(`/posts/${pathId(id)}/seen`)
  }

  /** Marca até 100 postagens como vistas. IDs vão como texto. */
  async markManySeen(ids: SnowflakeResolvable[]): Promise<void> {
    if (!ids.length || ids.length > Limits.SeenBatch) throw new HauzValidationError(`Envie de 1 a ${Limits.SeenBatch} IDs.`)
    await this.rest.post("/posts/seen", { post_ids: ids.map((i) => pathId(i, "post_ids")) })
  }
}
