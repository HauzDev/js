/**
 * Um `Map` com utilitários de coleção (`find`, `filter`, `map`, `first`...).
 *
 * É o tipo devolvido por listas que têm identificador natural (cargos, canais,
 * membros...).
 */
export class Collection<K, V> extends Map<K, V> {
  /** Primeiro valor da coleção (ou os `n` primeiros). */
  first(): V | undefined
  first(n: number): V[]
  first(n?: number): V | V[] | undefined {
    const values = [...this.values()]
    return n === undefined ? values[0] : values.slice(0, n)
  }

  /** Último valor da coleção. */
  last(): V | undefined {
    const values = [...this.values()]
    return values[values.length - 1]
  }

  /** Procura o primeiro valor que satisfaz `fn`. */
  find(fn: (value: V, key: K, collection: this) => boolean): V | undefined {
    for (const [k, v] of this) if (fn(v, k, this)) return v
    return undefined
  }

  /** Nova coleção só com o que satisfaz `fn`. */
  filter(fn: (value: V, key: K, collection: this) => boolean): Collection<K, V> {
    const out = new Collection<K, V>()
    for (const [k, v] of this) if (fn(v, k, this)) out.set(k, v)
    return out
  }

  /** Transforma cada valor num array. */
  map<T>(fn: (value: V, key: K, collection: this) => T): T[] {
    const out: T[] = []
    for (const [k, v] of this) out.push(fn(v, k, this))
    return out
  }

  /** `true` se algum valor satisfaz `fn`. */
  some(fn: (value: V, key: K, collection: this) => boolean): boolean {
    for (const [k, v] of this) if (fn(v, k, this)) return true
    return false
  }

  /** `true` se todos os valores satisfazem `fn`. */
  every(fn: (value: V, key: K, collection: this) => boolean): boolean {
    for (const [k, v] of this) if (!fn(v, k, this)) return false
    return true
  }

  /** Reduz a coleção a um único valor. */
  reduce<T>(fn: (acc: T, value: V, key: K, collection: this) => T, initial: T): T {
    let acc = initial
    for (const [k, v] of this) acc = fn(acc, v, k, this)
    return acc
  }

  /** Valores como array. */
  toArray(): V[] {
    return [...this.values()]
  }
}
