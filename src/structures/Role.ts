import type { Client } from "../client/Client"
import { PermissionsBitField, RolePosition } from "../util/Constants"
import type { Snowflake } from "../util/json"
import { Base } from "./Base"
import type { RoleEditOptions } from "../managers/CommunityManagers"

/** Cargo de comunidade. */
export class Role extends Base {
  declare id: Snowflake
  declare name: string
  /** Menor número = mais alto. `0` dono, `253` cargo de app, `254` membro, `255` convidado. */
  declare position: number
  declare permissions: number
  declare color?: number
  declare hoist?: boolean
  /** Só existe no cargo **protegido** de um app. */
  declare appId?: Snowflake

  constructor(client: Client, raw: unknown, readonly communityName: string) {
    super(client)
    this._patch(raw)
  }

  /** @internal */
  _patch(raw: unknown): this {
    this.assign(raw)
    return this
  }

  /** Cargo protegido de app: não pode ser editado, apagado, dado nem tirado. */
  get protected(): boolean {
    return this.appId !== undefined && this.appId !== null
  }
  /** Cargos reservados (dono, membro, convidado). */
  get reserved(): boolean {
    return this.position === RolePosition.Owner || this.position === RolePosition.Member || this.position === RolePosition.Guest
  }
  get permissionsField(): PermissionsBitField {
    return new PermissionsBitField(this.permissions)
  }
  /** Cor como `#rrggbb`. */
  get hexColor(): string {
    return `#${(this.color ?? 0).toString(16).padStart(6, "0")}`
  }

  edit(options: RoleEditOptions): Promise<Role> {
    return this.client.communities.resolve(this.communityName).roles.edit(this.id, options).then((r) => Object.assign(this, r))
  }
  delete(): Promise<void> {
    return this.client.communities.resolve(this.communityName).roles.delete(this.id)
  }


  override toString(): string {
    return `@${this.name}`
  }
}
