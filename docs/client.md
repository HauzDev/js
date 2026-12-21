# Cliente e eventos

```ts
const client = new Client(options?: ClientOptions)
await client.login(token?)
client.destroy()
```

## `ClientOptions`

| Opção | Tipo | Padrão | Descrição |
|---|---|---|---|
| `token` | `string` | `HAUZ_TOKEN` | Token do app |
| `baseURL` | `string` | `https://hauz.dev/api/v1` | URL da API |
| `webURL` | `string` | `https://hauz.dev` | Base dos links (`post.url`, `app.inviteURL`) |
| `rest` | `Partial<RESTOptions>` | | `timeout`, `retryOnRateLimit`, `maxRateLimitRetries`, `maxRateLimitWait`, `fetch` |
| `notifications` | `number` | `0` | Flags de notificação a receber (veja [Permissões e flags](permissions.md)) |
| `communities` | `Record<string, number>` | | Comunidades a acompanhar: nome → `1` posts, `2` comentários, `3` ambos |
| `gateway` | `boolean` | `true` | Conectar ao gateway no `login()` |
| `reconnect` | `boolean` | `true` | Reconectar o gateway sozinho |

## `login(token?)`

1. Define o token, busca `GET /user/me` e `GET /user/profile` e preenche `client.user`.
2. Conecta ao gateway (se `gateway !== false`), enviando as inscrições de `notifications` e `communities`.
3. Emite `ready`.

Lança `HauzError` (sem token), `HauzAPIError` (`code 1`, HTTP 401 — token inválido) ou `GatewayError` (falha ao abrir o gateway).

## Propriedades

`client.user` (`ClientUser`), `client.rest`, `client.gateway`, `client.isReady`, e os gerenciadores `posts`, `profiles`, `communities`, `feed`, `search`, `events`, `media`.

## Inscrições em tempo de execução

```ts
client.subscribeCommunity("sala", 3)   // 1 posts, 2 comentários, 3 ambos; 0 cancela
client.unsubscribeCommunity("sala")
client.subscribeNotifications(new NotificationFlagsBitField(["Mention", "Comment"]).bitfield)
```

## Eventos

| Evento | Argumentos | Quando |
|---|---|---|
| `ready` | `client` | Login concluído e gateway conectado |
| `resumed` | | Gateway reconectou (inscrições reenviadas) |
| `notification` | `Notification` | Aviso novo de um tipo inscrito |
| `unread` | | Algo mudou nas notificações → `client.user.fetchNotifications()` |
| `postCreate` | `Post` | Postagem nova em comunidade inscrita (inclui citações, reposts, eventos) |
| `commentCreate` | `Post` | Comentário novo em comunidade inscrita |
| `subscribed` | `{ community?, events }` | Inscrição confirmada (`community` ausente = notificações) |
| `unsubscribed` | `community, reason?` | Cancelada; `reason: "uninstalled"` se o app saiu da comunidade |
| `gatewayError` | `GatewayError` | O gateway recusou uma mensagem (códigos em [Gateway](gateway.md)) |
| `gatewayClose` | `code, reason, willReconnect` | Conexão fechada |
| `gatewayReconnecting` | `attempt, delayMs` | Nova tentativa agendada |
| `tokenInvalidated` | `code` | `4001`/`4002`/HTTP 401: **não reconecte com o mesmo token** |
| `rateLimit` | `{ method, path, endAt, retryAfter, willRetry }` | HTTP 429 recebido |
| `debug` | `string` | Requisições e eventos do socket |
| `error` | `Error` | Falhas inesperadas (sem listener, vai para `console.error`) |

```ts
client.on("tokenInvalidated", (code) => {
  console.error("Token invalidado:", code)
  process.exit(1)
})
```
