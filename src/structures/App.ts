import type { Client } from "../client/Client"
import type { Snowflake } from "../util/json"
import { Base } from "./Base"
import { Profile } from "./Profile"

/** App (bot) de uma organização. */
export class App extends Base {
  declare id: Snowflake
  declare profile: Profile
  /** Apps públicos podem ser instalados por qualquer um; privados, só pelo criador, organização e whitelist. */
  declare public: boolean
  /** App verificado (selo): até 130 comunidades em vez de 40. */
  declare verified: boolean
  /** Em quantas comunidades está instalado. */
  declare communities: number
  /** Só aparece se o app for público. */
  declare organization?: string
  /** Permissões dadas/pedidas (máscara), conforme a rota. */
  declare permissions?: number
  declare createdAt?: Date
  declare updatedAt?: Date

  constructor(client: Client, raw: any) {
    super(client)
    this.assign(raw, ["profile"])
    this.profile = new Profile(client, raw.profile)
  }

  /** Link para convidar/instalar o app. */
  get inviteURL(): string {
    return `${this.client.webURL}/apps/${this.profile.username}/invite`
  }

  /** Instala este app numa comunidade (exige *Gerenciar apps* de quem chama). */
  install(community: string, permissions?: number): Promise<void> {
    return this.client.communities.resolve(community).apps.install(this.id, permissions)
  }
  uninstall(community: string): Promise<void> {
    return this.client.communities.resolve(community).apps.uninstall(this.id)
  }
}
