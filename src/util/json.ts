/**
 * IDs do Hauz são inteiros de 64 bits (snowflake) e passam de
 * `Number.MAX_SAFE_INTEGER`. A biblioteca os trata **sempre como texto**.
 */

/** Um ID (snowflake) do Hauz, sempre representado como texto. */
export type Snowflake = string

/** Aceita ID como texto, número ou bigint. */
export type SnowflakeResolvable = Snowflake | number | bigint

/** Marcador interno: um inteiro que deve ser serializado sem aspas. */
export class RawInt {
  constructor(readonly value: string) {}
  toJSON(): string {
    return `__HZ_INT__${this.value}__`
  }
}

/**
 * Valida um ID e o devolve pronto para ir como **inteiro** no corpo JSON.
 * @throws {TypeError} se não for um inteiro positivo.
 */
export function intId(value: SnowflakeResolvable, name = "id"): RawInt {
  const text = String(value)
  if (!/^\d+$/.test(text)) throw new TypeError(`"${name}" deve ser um ID numérico, recebido: ${text}`)
  return new RawInt(text)
}

/** Valida um ID para ser usado em caminho de URL. */
export function pathId(value: SnowflakeResolvable, name = "id"): string {
  const text = String(value)
  if (!/^\d+$/.test(text)) throw new TypeError(`"${name}" deve ser um ID numérico, recebido: ${text}`)
  return text
}

/** `JSON.stringify` que escreve {@link RawInt} como inteiro, preservando 64 bits. */
export function stringifyJSON(value: unknown): string {
  return JSON.stringify(value).replace(/"__HZ_INT__(\d+)__"/g, "$1")
}

/**
 * `JSON.parse` que preserva inteiros grandes: números com 16 ou mais dígitos
 * (IDs) viram texto.
 */
export function parseJSON<T = unknown>(text: string): T {
  let out = ""
  const n = text.length
  let i = 0
  while (i < n) {
    const c = text.charCodeAt(i)
    if (c === 34) {
      // string
      let j = i + 1
      while (j < n && text.charCodeAt(j) !== 34) {
        if (text.charCodeAt(j) === 92) j++
        j++
      }
      out += text.slice(i, j + 1)
      i = j + 1
    } else if (c === 45 || (c >= 48 && c <= 57)) {
      let j = i + 1
      while (j < n) {
        const d = text.charCodeAt(j)
        if ((d >= 48 && d <= 57) || d === 46 || d === 101 || d === 69 || d === 43 || d === 45) j++
        else break
      }
      const token = text.slice(i, j)
      out += /^-?\d{16,}$/.test(token) ? `"${token}"` : token
      i = j
    } else {
      out += text[i]
      i++
    }
  }
  return JSON.parse(out) as T
}

/** Converte `snake_case` em `camelCase` (recursivo) e chaves de data em `Date`. */
export function camelize<T = any>(value: unknown): T {
  if (Array.isArray(value)) return value.map((v) => camelize(v)) as T
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {}
    for (const [key, val] of Object.entries(value)) {
      const camel = key.replace(/_([a-z0-9])/g, (_, ch: string) => ch.toUpperCase())
      if (/_(at|until)$/.test(key) && typeof val === "string") out[camel] = new Date(val)
      else out[camel] = camelize(val)
    }
    return out as T
  }
  return value as T
}
