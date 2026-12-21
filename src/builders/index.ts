import { HauzValidationError } from "../errors"
import { Limits } from "../util/Constants"
import type { SnowflakeResolvable } from "../util/json"

/** Fragmento de texto enviado à API. */
export interface TextFragmentInput {
  type: "TEXT"
  content: string
}
/** Fragmento de enquete enviado à API (`ends_at` em minutos). */
export interface PollFragmentInput {
  type: "POLL"
  title: string
  options: string[]
  ends_at: number
}
/** Imagem já enviada com `client.media.uploadImage()` (use o `id` devolvido, em até 24 h). */
export interface ImageFragmentInput {
  type: "IMAGE"
  pid: string
}
export type FragmentInput = TextFragmentInput | PollFragmentInput | ImageFragmentInput

/** Dados de uma enquete. */
export interface PollData {
  /** Pergunta. */
  title: string
  /** De 2 a 10 opções. */
  options: string[]
  /** Duração em minutos, de 1 a 50400 (padrão 1440 = 1 dia). */
  endsInMinutes?: number
}

/**
 * Monta uma enquete.
 *
 * @example
 * const poll = new PollBuilder().setTitle("Qual linguagem?").addOptions("Go", "Rust").setDuration(60)
 */
export class PollBuilder {
  title = ""
  options: string[] = []
  endsInMinutes = 1440

  constructor(data?: Partial<PollData>) {
    if (data?.title) this.title = data.title
    if (data?.options) this.options = [...data.options]
    if (data?.endsInMinutes) this.endsInMinutes = data.endsInMinutes
  }
  setTitle(title: string): this {
    this.title = title
    return this
  }
  addOptions(...options: string[]): this {
    this.options.push(...options)
    return this
  }
  setOptions(...options: string[]): this {
    this.options = options
    return this
  }
  /** Duração em minutos (1 a 50400). */
  setDuration(minutes: number): this {
    this.endsInMinutes = minutes
    return this
  }
  /** Valida e converte para o formato da API. @throws {HauzValidationError} */
  toJSON(): PollFragmentInput {
    const { min, max } = Limits.PollOptions
    if (!this.title) throw new HauzValidationError("A enquete precisa de um título.")
    if (this.options.length < min || this.options.length > max)
      throw new HauzValidationError(`A enquete precisa de ${min} a ${max} opções (recebido: ${this.options.length}).`)
    if (this.options.some((o) => !o))
      throw new HauzValidationError("Opções de enquete não podem ser vazias.")
    const d = Limits.PollDuration
    if (!Number.isInteger(this.endsInMinutes) || this.endsInMinutes < d.min || this.endsInMinutes > d.max)
      throw new HauzValidationError(`A duração da enquete deve estar entre ${d.min} e ${d.max} minutos.`)
    return { type: "POLL", title: this.title, options: this.options, ends_at: this.endsInMinutes }
  }
}

/** Opções para criar uma postagem ou comentário. */
export interface PostOptions {
  /** Título opcional (até 300). */
  title?: string
  /** Atalho: um fragmento `TEXT`. */
  content?: string
  /** Atalho: um fragmento `POLL`. */
  poll?: PollData | PollBuilder
  /** Atalho: imagens já enviadas (`id` de `client.media.uploadImage()`). */
  images?: string[]
  /** Fragmentos manuais (substitui `content`/`poll`/`images`). */
  data?: FragmentInput[]
  /** Responde a uma postagem (comentário). */
  parentId?: SnowflakeResolvable
  /** Comunidade de destino (exige `channelId`). */
  community?: string
  /** Canal de destino. */
  channelId?: SnowflakeResolvable
}

/**
 * Monta uma postagem.
 *
 * @example
 * await client.posts.create(
 *   new PostBuilder().setTitle("Olá").setContent("Primeira postagem!").setCommunity("sala", 77),
 * )
 */
export class PostBuilder {
  options: PostOptions = {}
  setTitle(title: string): this {
    this.options.title = title
    return this
  }
  setContent(content: string): this {
    this.options.content = content
    return this
  }
  setPoll(poll: PollData | PollBuilder): this {
    this.options.poll = poll
    return this
  }
  /** Anexa imagens enviadas com `client.media.uploadImage()` (passe o `id`). */
  addImage(pid: string): this {
    ;(this.options.images ??= []).push(pid)
    return this
  }
  /** Posta numa comunidade e canal. */
  setCommunity(community: string, channelId: SnowflakeResolvable): this {
    this.options.community = community
    this.options.channelId = channelId
    return this
  }
  /** Torna a postagem um comentário. */
  setParent(parentId: SnowflakeResolvable): this {
    this.options.parentId = parentId
    return this
  }
  toJSON(): PostOptions {
    return { ...this.options }
  }
}

/** O que {@link PostManager.create} aceita: texto simples, opções ou um builder. */
export type PostResolvable = string | PostOptions | PostBuilder

/** Normaliza {@link PostResolvable} em {@link PostOptions}. */
export function resolvePostOptions(input: PostResolvable): PostOptions {
  if (typeof input === "string") return { content: input }
  if (input instanceof PostBuilder) return input.toJSON()
  return input
}

/**
 * Converte `content`/`poll`/`data` em fragmentos da API e valida os limites.
 * @throws {HauzValidationError}
 */
export function buildFragments(o: Pick<PostOptions, "content" | "poll" | "data" | "images">): FragmentInput[] {
  let frags: FragmentInput[]
  if (o.data) frags = o.data
  else {
    frags = []
    if (o.content !== undefined) frags.push({ type: "TEXT", content: o.content })
    for (const pid of o.images ?? []) frags.push({ type: "IMAGE", pid })
    if (o.poll) frags.push((o.poll instanceof PollBuilder ? o.poll : new PollBuilder(o.poll)).toJSON())
  }
  let chars = 0
  for (const f of frags) {
    if (f.type === "TEXT") chars += f.content.length
    else if (f.type === "IMAGE") {
      if (!f.pid) throw new HauzValidationError("Fragmento IMAGE precisa de `pid`.")
    } else if (f.type === "POLL") new PollBuilder({ title: f.title, options: f.options, endsInMinutes: f.ends_at }).toJSON()
    else throw new HauzValidationError(`Tipo de fragmento inválido: ${(f as { type: string }).type}`)
  }
  if (chars > Limits.PostText)
    throw new HauzValidationError(`Texto com ${chars} caracteres; o máximo é ${Limits.PostText}.`)
  return frags
}

/** Valida o título de postagem (até 300). */
export function checkPostTitle(title?: string): void {
  if (title !== undefined && title.length > Limits.PostTitle)
    throw new HauzValidationError(`O título aceita no máximo ${Limits.PostTitle} caracteres.`)
}

/** Dados de um evento de comunidade. */
export interface EventData {
  /** Até 200 caracteres. */
  title: string
  /** Descrição, até 2000. */
  content?: string
  /** Início: no futuro e em até 365 dias. */
  startsAt: Date | string
  /** Local, até 200. */
  location?: string
  /** Canal onde o evento será anunciado (repost). */
  channelId?: SnowflakeResolvable
}

/**
 * Monta um evento.
 * @example
 * new EventBuilder().setTitle("Meetup").setStartsAt(new Date("2027-01-15T22:00:00Z")).setLocation("Online")
 */
export class EventBuilder {
  data: Partial<EventData> = {}
  setTitle(title: string): this {
    this.data.title = title
    return this
  }
  setContent(content: string): this {
    this.data.content = content
    return this
  }
  setStartsAt(date: Date | string): this {
    this.data.startsAt = date
    return this
  }
  setLocation(location: string): this {
    this.data.location = location
    return this
  }
  setChannel(channelId: SnowflakeResolvable): this {
    this.data.channelId = channelId
    return this
  }
  toJSON(): Partial<EventData> {
    return { ...this.data }
  }
}

/** Converte data em ISO 8601. @throws {HauzValidationError} se inválida. */
export function toISO(date: Date | string, name = "data"): string {
  const d = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(d.getTime())) throw new HauzValidationError(`"${name}" não é uma data válida.`)
  return d.toISOString()
}

/** Item de regra. */
export interface RuleData {
  title: string
  description?: string
  /** Um nível de subregras. */
  subrules?: RuleData[]
}

/**
 * Monta a lista de regras de uma comunidade ou canal.
 * @example
 * new RulesBuilder().addRule("Respeito", "Seja gentil").addRule({ title: "Spam", subrules: [{ title: "Sem links" }] })
 */
export class RulesBuilder {
  rules: RuleData[] = []
  addRule(title: string | RuleData, description?: string): this {
    this.rules.push(typeof title === "string" ? { title, ...(description ? { description } : {}) } : title)
    return this
  }
  toJSON(): RuleData[] {
    return this.rules.map((r) => ({ ...r }))
  }
}
