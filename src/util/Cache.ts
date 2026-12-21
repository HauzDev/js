import { Collection } from "./Collection"

/** Opções de um {@link Cache}. */
export interface CacheOptions {
  /** Máximo de entradas; ao estourar, as menos usadas saem (LRU). Padrão: 1.000.000. */
  maxSize?: number
  /** Tempo de vida de cada entrada em ms. `0` ou ausente = não expira. */
  ttl?: number
}

/** Tamanho padrão do cache: gigantesco. */
export const DEFAULT_CACHE_SIZE = 1_000_000

/** `Collection` com limite de tamanho (LRU) e expiração opcional. */
export class Cache<K, V> extends Collection<K, V> {
  maxSize: number
  ttl: number
  private readonly stamps = new Map<K, number>()

  constructor(options: CacheOptions = {}) {
    super()
    this.maxSize = options.maxSize ?? DEFAULT_CACHE_SIZE
    this.ttl = options.ttl ?? 0
  }

  override get(key: K): V | undefined {
    if (!super.has(key)) return undefined
    if (this.ttl > 0 && Date.now() - (this.stamps.get(key) ?? 0) > this.ttl) {
      this.delete(key)
      return undefined
    }
    // reinsere para marcar como o mais recente
    const v = super.get(key) as V
    super.delete(key)
    super.set(key, v)
    return v
  }

  override set(key: K, value: V): this {
    super.delete(key)
    super.set(key, value)
    this.stamps.set(key, Date.now())
    while (this.size > this.maxSize) this.delete(this.keys().next().value as K)
    return this
  }

  override delete(key: K): boolean {
    this.stamps.delete(key)
    return super.delete(key)
  }

  override clear(): void {
    this.stamps.clear()
    super.clear()
  }
}
