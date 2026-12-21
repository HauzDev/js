/**
 * Conjunto de flags guardado como máscara de bits.
 *
 * @example
 * const perms = new PermissionsBitField(["Post", "Comment"])
 * perms.has("Post") // true
 */
export class BitField<F extends Record<string, number>> {
  /** Máscara numérica. */
  bitfield: number

  constructor(
    protected readonly flags: F,
    bits: number | keyof F | Array<number | keyof F> | BitField<F> = 0,
  ) {
    this.bitfield = BitField.resolve(flags, bits)
  }

  /** Converte número, nome de flag, array ou outro BitField em máscara. */
  static resolve<F extends Record<string, number>>(
    flags: F,
    bit: number | keyof F | Array<number | keyof F> | BitField<F>,
  ): number {
    if (typeof bit === "number") return bit
    if (bit instanceof BitField) return bit.bitfield
    if (Array.isArray(bit)) return bit.reduce<number>((acc, b) => acc | BitField.resolve(flags, b), 0)
    const value = flags[bit as keyof F]
    if (value === undefined) throw new RangeError(`Flag inválida: ${String(bit)}`)
    return value
  }

  /** `true` se **todas** as flags dadas estão ligadas. */
  has(bit: number | keyof F | Array<number | keyof F>): boolean {
    const mask = BitField.resolve(this.flags, bit)
    return (this.bitfield & mask) === mask
  }

  /** `true` se **alguma** das flags dadas está ligada. */
  any(bit: number | keyof F | Array<number | keyof F>): boolean {
    return (this.bitfield & BitField.resolve(this.flags, bit)) !== 0
  }

  /** Liga flags (muta e devolve `this`). */
  add(...bits: Array<number | keyof F | Array<number | keyof F>>): this {
    for (const b of bits) this.bitfield |= BitField.resolve(this.flags, b)
    return this
  }

  /** Desliga flags (muta e devolve `this`). */
  remove(...bits: Array<number | keyof F | Array<number | keyof F>>): this {
    for (const b of bits) this.bitfield &= ~BitField.resolve(this.flags, b)
    return this
  }

  /** Nomes das flags ligadas. */
  toArray(): Array<keyof F> {
    return (Object.keys(this.flags) as Array<keyof F>).filter((k) => (this.bitfield & this.flags[k]!) === this.flags[k])
  }

  /** Máscara numérica (para enviar à API). */
  valueOf(): number {
    return this.bitfield
  }

  toJSON(): number {
    return this.bitfield
  }
}
