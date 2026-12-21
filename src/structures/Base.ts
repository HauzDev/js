import type { Client } from "../client/Client"
import { camelize } from "../util/json"

/** Base de todas as estruturas: guarda o {@link Client} dono. */
export abstract class Base {
  constructor(readonly client: Client) {}

  /** Copia os campos de um objeto bruto da API (convertidos para camelCase). */
  protected assign(raw: unknown, skip: string[] = []): void {
    const data = camelize<Record<string, unknown>>(raw)
    for (const key of skip) delete data[key]
    Object.assign(this, data)
  }
}
