# Gateway (WebSocket)

`GET /apps/gateway` entrega os avisos do perfil do app e as postagens/comentários das comunidades onde está instalado. **Nada chega sem inscrição.** Via `Client` (recomendado) isso é automático; `client.gateway` expõe a conexão.

## Notificações

```ts
import { NotificationFlagsBitField } from "hauz.js"

const flags = new NotificationFlagsBitField(["Mention", "Comment", "Like"])
const client = new Client({ notifications: flags.bitfield })
// ou, depois: client.subscribeNotifications(flags.bitfield)  (0 para de receber)
```

Cada tipo tem uma flag `1 << n` (lista completa em [Permissões e flags](permissions.md)). Flag inexistente é recusada localmente (`HauzValidationError`) e, no servidor, responderia `error` com `code: 1`. A inscrição vale só enquanto o socket está aberto — a biblioteca a **reenvia ao reconectar**.

Evento `unread`: algo mudou (ex.: marcadas como lidas); busque de novo `client.user.fetchNotifications()`. Só é enviado a quem tem alguma flag.

## Postagens e comentários de comunidade

| Flag | Valor | Evento do cliente | Quando |
|---|---|---|---|
| `CommunityEventFlags.PostCreated` | `1 << 0` | `postCreate` | Postagem nova (inclui citações, reposts e eventos) |
| `CommunityEventFlags.CommentCreated` | `1 << 1` | `commentCreate` | Comentário novo em qualquer postagem da comunidade |

Use `3` para os dois. Postagens que o app não pode ver (canal restrito, apagada) não são enviadas. O `Post` recebido é o mesmo que `posts.fetch()` devolveria.

```ts
const client = new Client({ communities: { sala: 3, avisos: 1 } })
client.subscribeCommunity("outra", CommunityEventFlags.CommentCreated)
client.unsubscribeCommunity("avisos")
```

Limites: até **130 comunidades por socket**; mensagens de até **1024 bytes** (validado localmente).

Repetir `subscribe` para a mesma comunidade **troca** as flags; `events: 0` cancela. Eventos do período em que o socket esteve fora **não** são reenviados: busque por `community.fetchFeed()`.

### Erros do gateway (`gatewayError`)

`GatewayError.code` (`GatewayErrorCodes`):

| `code` | Constante | Significado |
|---|---|---|
| `1` | `InvalidMessage` | Mensagem, tipo ou flags inválidos (só valem `1`, `2` e `3` em comunidades) |
| `2` | `CommunityNotFound` | Comunidade não existe |
| `3` | `NotInstalled` | O app não está instalado na comunidade |
| `4` | `TooMany` | Comunidades demais neste socket, ou conexões demais |

`error.community` indica a comunidade quando houver.

### Fechamento (`gatewayClose`)

| Código | Constante | Significado | A biblioteca |
|---|---|---|---|
| `4001` | `TokenInvalidated` | Token resetado, invalidado ou organização suspensa | **Não reconecta**; emite `tokenInvalidated` |
| `4002` | `TooManySessions` | Passou de 150 sessões: token **invalidado** e organização notificada | **Não reconecta**; emite `tokenInvalidated` |
| `1013` | `TryAgainLater` | Conexões demais ou reinício | Reconecta com espera mínima de 5 s |
| outros | | Queda de rede etc. | Reconecta com backoff exponencial (1 s → 30 s) |

Ao conectar, **HTTP 401** (`code 1`) significa token ausente, inválido ou invalidado: `login()` rejeita com `GatewayError`.

O servidor confere o token a cada 30 segundos e envia pings; o `ws` responde automaticamente.

## Uso direto

```ts
import { Gateway } from "hauz.js"

const gw = new Gateway({ url: client.gatewayURL, authorization: client.rest.authorization })
gw.on("message", (m) => console.log(m))
await gw.connect()
gw.subscribe("sala", 3)
gw.setNotifications(1 << 9)
```

## Avisos de comunidade e de notificações

`community.watch()` (`GET /communities/:name/ws`) avisa **sem dados** quando algo muda (`community`, `channels`, `roles`, `members`, `presence`); busque de novo pela API. Fechamento `4001`: acesso encerrado.

```ts
const watcher = await client.communities.resolve("sala").watch()
watcher.on("changed", (kind) => console.log("mudou:", kind))
watcher.on("close", (code) => code === 4001 && console.log("acesso encerrado"))
```

`client.user.connectNotificationSocket()` abre `/user/me/notifications/ws` (primeira mensagem: `{ type: "ready", unread }`). Para apps, prefira o gateway.
