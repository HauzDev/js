# Permissões e flags

## Permissões de comunidade — `PermissionFlags` / `PermissionsBitField`

| Bit | Flag | Permissão |
|---|---|---|
| `1<<0` | `Admin` | Admin |
| `1<<1` | `Post` | Postar |
| `1<<2` | `Comment` | Comentar |
| `1<<3` | `ViewPosts` | Ver postagens |
| `1<<4` | `DeleteOthersPosts` | Apagar postagens de outros |
| `1<<5` | `Pin` | Fixar |
| `1<<6` | `ManageCommunity` | Gerenciar comunidade |
| `1<<7` | `ManageRoles` | Gerenciar cargos |
| `1<<8` | `ViewChannels` | Ver canais |
| `1<<9` | `ManageChannels` | Gerenciar canais |
| `1<<10` | `ViewAuditLog` | Ver auditoria |
| `1<<11` | `ManageMembers` | Gerenciar membros |
| `1<<12` | `ManageEvents` | Gerenciar eventos |
| `1<<13` | `RepostFromOtherCommunities` | Repostar/citar postagens de outras comunidades |
| `1<<14` | `ManageApps` | Gerenciar apps |

```ts
const perms = new PermissionsBitField(["Post", "Comment"])
perms.has("Post")            // true
perms.add("Pin").remove("Comment")
perms.hasWithAdmin("ManageRoles") // Admin conta como "tudo"
perms.toArray()              // ["Post", "Pin"]
perms.bitfield               // número para a API

channel.permissionsField.has("Post") // permissões efetivas do app no canal
role.permissionsField
```

## Notificações do gateway — `NotificationFlags`

`1 << n`, na ordem: `Follow`(0) `OrganizationInvite` `FollowRequest` `Acknowledgment` `EventReminder` `EventStarted` `EventUpdated` `InviteReceived` `Comment`(8) `Mention`(9) `Like` `Repost` `Quote` `PollVote` `FollowAccepted` `BestFriend` `AcknowledgmentApproved` `AcknowledgmentComment` `EventAttendee` `OrganizationMember` `OrganizationMembership` `CommunityMember` `CommunityRequest` `CommunityRole` `CommunityModeration`(24) `PollEnded` `InviteUsed` `Moderation`(27).

```ts
new NotificationFlagsBitField(["Mention", "Comment"]).bitfield // 768
NotificationFlagsBitField.All
```

## Eventos de comunidade — `CommunityEventFlags`

`PostCreated` = `1`, `CommentCreated` = `2`; `CommunityEventsBitField.All` = `3`.

## Outras constantes

`PostType`, `FragmentType`, `ChannelType`, `CommunityVisibility`, `Verification`, `VoteType`, `ReportReason`, `ReportStatus`, `PresenceStatus`, `FeedTab`, `CommentsFrom`, `AcknowledgmentsFrom`, `FeedMuteKind`, `NotificationType`, `RolePosition`, `Limits` (todos os limites numéricos da plataforma).
