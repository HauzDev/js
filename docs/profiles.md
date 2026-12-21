# Perfis e conta do app

## Perfis (`client.profiles` e `Profile`)

Para apps só são visíveis perfis que interagiram com o app ou dividem uma comunidade com ele.

| Método | Rota | Erros |
|---|---|---|
| `fetch(user)` | `GET /profiles/:u` | `1001` (404) não existe, não visível ou suspenso |
| `fetchPosts(user, { type, scope, sort, page, limit })` | `GET /profiles/:u/posts` | |
| `fetchFollowers(user)` / `fetchFollows(user)` | `GET /followers`, `/follows` | `1001`; `1002` relações ocultas ou perfil privado |
| `fetchRelationship(user)` | `GET /following` | `youFollow` sempre `null` (apps não seguem); `followsYou` |
| `fetchRelationshipBetween(a, b)` | `GET /following/:other` | `1001` algum não existe; `1002` privado/oculto |
| `fetchAffiliates(user)` | `GET /affiliates` | |
| `acceptFollowRequest(app, requester)` | `POST /follow-requests/:r/accept` | `1001` |
| `declineFollowRequest(app, requester)` | `DELETE /follow-requests/:r` | `1001` |
| `fetchAcknowledgments(user)` | `GET /acknowledgments` | `1001`; `1002` perfil privado |
| `sendAcknowledgment(user, msg)` | `POST /acknowledgments` | `1001`; `1003` não são amigos ou o perfil não aceita; msg 1–500 |
| `commentAcknowledgment(user, id, txt)` | `POST /acknowledgments/:id/comment` | `1003`; `1004` não existe ou não aprovado; 1–500 |
| `block(user)` / `unblock(user)` | `POST/DELETE /block` | |
| `report(user, reason, details?)` | `POST /report` | `1002` já existe denúncia em aberto |

`type`: `all`/`post`/`comment`; `scope`: `all`/`profile`/`community`; `sort`: `new`, `popular`, `views`, `top`, `worst`, `comments`.

Perfis de app trazem `appId` e `isApp: true`. `verification`: `USER`, `ORGANIZATION`, `PLATFORM_OFFICIAL`, `IMPORTANT_TECH`, `GOVERNMENT`, `APP_VERIFIED`.

## O próprio app (`client.user`)

```ts
await client.user.edit({ name: "Meu App", bio: "Um bot útil", pronouns: "" }) // username A-Za-z0-9_ 3–21 · name ≤ 50 · bio ≤ 160 · pronouns ≤ 30
await client.user.setAvatar("./logo.png")
await client.user.setBanner(blob)
await client.user.setAcknowledgmentSettings({ acknowledgmentsFrom: "FRIENDS", acknowledgmentCommentsFrom: "BEST_FRIENDS" })
await client.user.setProfilePrivacy({ isPrivate: false, commentsFrom: "EVERYONE", hideFollowRelations: false })
```

| Grupo | Métodos |
|---|---|
| Conta | `fetchMe()`, `fetchProfile()` |
| Reconhecimentos | `fetchAcknowledgments({ status })`, `approveAcknowledgment(id)`, `unapproveAcknowledgment(id)`, `deleteAcknowledgment(id)` (`1001` se não existe ou não é do app) |
| Bloqueios/histórico | `fetchBlocks()`, `fetchHistory()`, `clearHistory()`, `removeFromHistory(postId)`, `fetchXp()` |
| Notificações | `fetchNotifications({ unread })`, `markNotificationsRead(ids?)`, `deleteReadNotifications()`, `fetchNotificationSettings()`, `setNotificationSettings({ mentions, comments, likes, reposts, quotes, events, ... })`, `connectNotificationSocket()` |
| Presença | `fetchStatus()`, `setStatus("available" \| "dnd" \| "afk" \| "offline")` |
| Feed | `fetchFeedMutes()`, `addFeedMute(kind, target)` (`5` alvo inexistente), `removeFeedMute(kind, target)`, `fetchInterests()`, `clearInterests()` |
| Preferências | `accountPrivacy({ telemetryPostOpens? })`, `language("pt" \| "en" \| "es" \| "fr")`, `fetchFlags()` |

```ts
const { notifications, unread } = await client.user.fetchNotifications({ unread: true })
for (const n of notifications) await n.markRead()
```

Tipos de notificação (`NotificationType`): `FOLLOW`, `FOLLOW_REQUEST`, `FOLLOW_ACCEPTED`, `BEST_FRIEND`, `COMMENT`, `MENTION`, `LIKE`, `REPOST`, `QUOTE`, `POLL_VOTE`, `ACKNOWLEDGMENT`…, `EVENT_*`, `COMMUNITY_*`, `ORGANIZATION_*`, `MODERATION` (lista completa em [Permissões e flags](permissions.md)). Campos extras conforme o tipo: `action`, `reason`, `note`, `status`, `username`, `title`, `startsAt`, `community`, `organizationId`.

