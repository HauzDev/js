import type { Client } from "../client/Client"
import type { Snowflake } from "../util/json"
import { Base } from "./Base"
import { Profile } from "./Profile"

/** Membro de uma comunidade. */
export class Member extends Base {
  declare profile: Profile
  /** IDs dos cargos. */
  declare roles: Snowflake[]
  declare joinedAt: Date
  /** Só aparece para quem gerencia membros. */
  declare mutedUntil?: Date
  declare mutedRemainingSeconds?: number
  declare presence?: string

  constructor(client: Client, raw: any, readonly communityName: string) {
    super(client)
    this.assign(raw, ["profile"])
    this.profile = new Profile(client, raw.profile)
    this.roles ??= []
  }

  get username(): string {
    return this.profile.username
  }
  get muted(): boolean {
    return this.mutedUntil !== undefined && this.mutedUntil.getTime() > Date.now()
  }
  private get community() {
    return this.client.communities.resolve(this.communityName)
  }
  addRole(roleId: Snowflake | number): Promise<void> {
    return this.community.members.addRole(this.username, roleId)
  }
  removeRole(roleId: Snowflake | number): Promise<void> {
    return this.community.members.removeRole(this.username, roleId)
  }
  ban(reason?: string): Promise<void> {
    return this.community.moderation.ban(this.username, reason)
  }
  kick(reason?: string): Promise<void> {
    return this.community.moderation.kick(this.username, reason)
  }
  mute(durationMinutes: number, reason?: string): Promise<void> {
    return this.community.moderation.mute(this.username, durationMinutes, reason)
  }
  unmute(reason?: string): Promise<void> {
    return this.community.moderation.unmute(this.username, reason)
  }
  override toString(): string {
    return this.profile.toString()
  }
}
