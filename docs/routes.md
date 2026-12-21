# Referência de rotas

Cada rota da API de apps e o método correspondente. `cm` = `client.communities.resolve(nome)`.

## Gateway e conexões

| Rota | Biblioteca |
|---|---|
| `GET /apps/gateway` (WS) | `client.login()` / `client.gateway` / `new Gateway()` |
| `GET /communities/:name/ws` (WS) | `community.watch()` |
| `GET /user/me/notifications/ws` (WS) | `client.user.connectNotificationSocket()` |

## Postagens

| Rota | Biblioteca |
|---|---|
| `POST /posts` | `client.posts.create()` · `post.reply()` · `channel.send()` |
| `GET /posts/:id` | `client.posts.fetch(id)` · `post.fetch()` |
| `PATCH /posts/:id` | `client.posts.edit()` · `post.edit()` |
| `DELETE /posts/:id` | `client.posts.delete()` · `post.delete()` |
| `GET /posts/:id/comments` | `posts.fetchComments()` · `post.fetchComments()` |
| `POST /posts/:id/repost` | `posts.repost()` · `post.repost()` |
| `POST /posts/:id/quote` | `posts.quote()` · `post.quote()` |
| `POST /posts/:id/like` | `posts.like()` · `post.like()` |
| `PATCH /posts/:id/like` | `posts.changeVote()` |
| `DELETE /posts/:id/like` | `posts.removeVote()` |
| `POST /posts/:id/polls/:fragment-id/vote` | `posts.votePoll()` · `post.votePoll()` |
| `GET /posts/:id/polls/:fragment-id/votes` | `posts.fetchPollResults()` |
| `POST /posts/:id/report` | `posts.report()` · `post.report()` |
| `POST /posts/:id/seen` | `posts.markSeen()` |
| `POST /posts/seen` | `posts.markManySeen()` |

## Eventos

| Rota | Biblioteca |
|---|---|
| `POST /communities/:name/events` | `cm.events.create()` |
| `GET /communities/:name/events` | `cm.events.list()` |
| `POST /events/:id/attendees` | `client.events.attend()` |
| `DELETE /events/:id/attendees` | `client.events.unattend()` |
| `PATCH /events/:id` | `client.events.edit()` |
| `POST /events/:id/start` | `client.events.start()` |

## Mídia, feed, busca

| Rota | Biblioteca |
|---|---|
| `POST /media` | `client.media.uploadImage()` |
| `POST /media/file` | `client.media.uploadFile()` |
| `POST /media/video` | `client.media.uploadVideo()` |
| `GET /feed` | `client.feed.fetch()` |
| `GET /search/posts` | `client.search.posts()` |
| `GET /search/comments` | `client.search.comments()` |
| `GET /search/profiles` | `client.search.profiles()` |

## Perfis

| Rota | Biblioteca |
|---|---|
| `GET /profiles/:username` | `profiles.fetch()` |
| `GET /profiles/:username/posts` | `profiles.fetchPosts()` |
| `GET /profiles/:username/followers` | `profiles.fetchFollowers()` |
| `GET /profiles/:username/follows` | `profiles.fetchFollows()` |
| `GET /profiles/:username/following` | `profiles.fetchRelationship()` |
| `GET /profiles/:username/following/:other` | `profiles.fetchRelationshipBetween()` |
| `GET /profiles/:username/affiliates` | `profiles.fetchAffiliates()` |
| `POST /profiles/:username/follow-requests/:requester/accept` | `profiles.acceptFollowRequest()` |
| `DELETE /profiles/:username/follow-requests/:requester` | `profiles.declineFollowRequest()` |
| `GET /profiles/:username/acknowledgments` | `profiles.fetchAcknowledgments()` |
| `POST /profiles/:username/acknowledgments` | `profiles.sendAcknowledgment()` |
| `POST /profiles/:username/acknowledgments/:id/comment` | `profiles.commentAcknowledgment()` |
| `POST` / `DELETE /profiles/:username/block` | `profiles.block()` / `unblock()` |
| `POST /profiles/:username/report` | `profiles.report()` |

## Conta do app (`client.user`)

| Rota | Biblioteca |
|---|---|
| `GET /user/me` | `fetchMe()` |
| `GET /user/me/notifications` | `fetchNotifications()` |
| `POST /user/me/notifications/read` | `markNotificationsRead()` |
| `DELETE /user/me/notifications/read` | `deleteReadNotifications()` |
| `PATCH /user/me/notifications` | `fetchNotificationSettings()` / `setNotificationSettings()` |
| `GET` / `PUT /user/me/status` | `fetchStatus()` / `setStatus()` |
| `GET` / `PUT /user/me/feed-mutes` | `fetchFeedMutes()` / `addFeedMute()` |
| `DELETE /user/me/feed-mutes/:kind/:target` | `removeFeedMute()` |
| `GET` / `DELETE /user/me/interests` | `fetchInterests()` / `clearInterests()` |
| `PATCH /user/me/privacy` | `accountPrivacy()` |
| `PATCH /user/me/language` | `language()` |
| `GET /user/me/flags` | `fetchFlags()` |
| `GET /user/profile` | `fetchProfile()` |
| `PATCH /user/profile` | `edit()` |
| `PUT /user/profile/avatar` · `/banner` | `setAvatar()` · `setBanner()` |
| `PATCH /user/profile/settings` | `setAcknowledgmentSettings()` |
| `PATCH /user/profile/privacy` | `setProfilePrivacy()` |
| `GET /user/profile/acknowledgments` | `fetchAcknowledgments()` |
| `PATCH /user/profile/acknowledgments/:id/approve` · `/unapprove` | `approveAcknowledgment()` · `unapproveAcknowledgment()` |
| `DELETE /user/profile/acknowledgments/:id` | `deleteAcknowledgment()` |
| `GET /user/profile/blocks` | `fetchBlocks()` |
| `GET` / `DELETE /user/profile/history` | `fetchHistory()` / `clearHistory()` |
| `DELETE /user/profile/history/:post_id` | `removeFromHistory()` |
| `GET /user/profile/xp` | `fetchXp()` |

## Comunidades

| Rota | Biblioteca |
|---|---|
| `GET /communities` | `communities.list()` |
| `PATCH /communities` | `communities.reorder()` |
| `GET /communities/search` | `communities.search()` |
| `GET /communities/:name` | `communities.fetch()` · `community.fetch()` |
| `PATCH /communities/:name` | `communities.edit()` · `community.edit()` |
| `POST /communities/:name/leave` | `community.leave()` |
| `PUT /communities/:name/avatar` · `/banner` | `community.setAvatar()` · `setBanner()` |
| `GET /communities/:name/sidebar` | `community.fetchSidebar()` |
| `POST /communities/:name/seen` | `community.markSeen()` |
| `POST /communities/:name/channels/:id/seen` | `channels.markSeen()` · `channel.markSeen()` |
| `GET /communities/:name/feed` | `community.fetchFeed()` |

### Canais, cargos, membros

| Rota | Biblioteca |
|---|---|
| `GET /communities/:name/channels` | `cm.channels.list()` |
| `POST /communities/:name/channels` | `cm.channels.create()` |
| `PATCH /communities/:name/channels` | `cm.channels.move()` · `channel.move()` |
| `GET /communities/:name/channels/:id` | `cm.channels.fetch()` |
| `PATCH /communities/:name/channels/:id` | `cm.channels.edit()` · `channel.edit()` |
| `DELETE /communities/:name/channels/:id` | `cm.channels.delete()` · `channel.delete()` |
| `GET /communities/:name/channels/:id/permissions` | `cm.channels.fetchPermissions()` |
| `PATCH /communities/:name/channels/:id/permissions` | `cm.channels.setPermission()` / `clearPermission()` |
| `GET /communities/:name/channels/:id/feed` | `cm.channels.fetchFeed()` · `channel.fetchFeed()` |
| `GET` / `POST /communities/:name/roles` | `cm.roles.list()` / `create()` |
| `PATCH` / `DELETE /communities/:name/roles/:id` | `cm.roles.edit()` / `delete()` · `role.edit()` / `delete()` |
| `GET /communities/:name/members` | `cm.members.list()` |
| `POST` / `DELETE /communities/:name/members/:username/roles` | `cm.members.addRole()` / `removeRole()` |

### Moderação

| Rota | Biblioteca |
|---|---|
| `DELETE /communities/:name/mod/post/:id` | `cm.moderation.hidePost()` |
| `POST /communities/:name/mod/post/:id/restore` | `cm.moderation.restorePost()` |
| `POST /communities/:name/mod/user/:username/ban` · `unban` · `kick` · `mute` · `unmute` | `ban()` · `unban()` · `kick()` · `mute()` · `unmute()` |
| `GET /communities/:name/mod/bans` | `fetchBans()` |
| `GET /communities/:name/mod/requests` | `fetchRequests()` |
| `POST /communities/:name/mod/requests/:username/approve` · `reject` | `approveRequest()` · `rejectRequest()` |
| `GET /communities/:name/mod/reports` | `fetchReports()` |
| `PATCH /communities/:name/mod/reports/:id` | `resolveReport()` |
| `GET /communities/:name/audit-logs` | `fetchAuditLogs()` |

### Regras e apps

| Rota | Biblioteca |
|---|---|
| `GET /communities/:name/rules` | `cm.rules.fetch()` |
| `PUT /communities/:name/rules` | `cm.rules.set()` |
| `POST /communities/:name/rules/accept` | `cm.rules.accept()` |
| `GET /communities/:name/apps` | `cm.apps.list()` |
| `POST /communities/:name/apps/:id` | `cm.apps.install()` · `app.install()` |
| `DELETE /communities/:name/apps/:id` | `cm.apps.uninstall()` · `app.uninstall()` |
