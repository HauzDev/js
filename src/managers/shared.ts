import { HauzValidationError } from "../errors"
import { Limits } from "../util/Constants"

/** Paginação das listas: `page` a partir de 0; `limit` padrão 20, máx. 50. */
export interface PageOptions {
  page?: number
  limit?: number
}

/** Valida e normaliza `page`/`limit` para query string. */
export function pageQuery(opts?: PageOptions): Record<string, number | undefined> {
  if (!opts) return {}
  if (opts.page !== undefined && (!Number.isInteger(opts.page) || opts.page < 0))
    throw new HauzValidationError("`page` deve ser um inteiro ≥ 0.")
  if (opts.limit !== undefined && (!Number.isInteger(opts.limit) || opts.limit < 1 || opts.limit > Limits.PageSize.max))
    throw new HauzValidationError(`\`limit\` deve estar entre 1 e ${Limits.PageSize.max}.`)
  return { page: opts.page, limit: opts.limit }
}

/** Valida o texto de busca (1 a 100 caracteres). */
export function checkSearchQuery(q: string): void {
  if (typeof q !== "string" || q.length < Limits.Search.min || q.length > Limits.Search.max)
    throw new HauzValidationError(`A busca (\`q\`) deve ter entre ${Limits.Search.min} e ${Limits.Search.max} caracteres.`)
}

/** Valida um motivo de moderação (até 500). */
export function checkReason(reason?: string): void {
  if (reason !== undefined && reason.length > Limits.ModerationReason)
    throw new HauzValidationError(`\`reason\` aceita no máximo ${Limits.ModerationReason} caracteres.`)
}

/** Garante ao menos um campo definido (rotas "envie ao menos um campo"). */
export function requireAtLeastOne(obj: object, what = "campo"): void {
  if (!Object.values(obj).some((v) => v !== undefined))
    throw new HauzValidationError(`Envie ao menos um ${what}.`)
}

/** Remove chaves `undefined` do corpo. */
export function clean<T extends Record<string, unknown>>(obj: T): T {
  for (const k of Object.keys(obj)) if (obj[k] === undefined) delete obj[k]
  return obj
}
