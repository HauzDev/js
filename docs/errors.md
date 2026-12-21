# Erros

## Hierarquia de classes

| Classe | Quando |
|---|---|
| `HauzError` | Base de todos os erros da biblioteca |
| `HauzAPIError` | A API respondeu erro (`status`, `code`, `method`, `path`, `timestamp`, `description`, `body`) |
| `RateLimitError` | Subclasse de `HauzAPIError`: HTTP 429, `code: 4` (`endAt`, `retryAfter`) |
| `HTTPError` | Falha de rede, timeout ou resposta de erro sem JSON (`status` pode ser `null`, `cause`) |
| `HauzValidationError` | Argumento inválido detectado **antes** de enviar (limites, campos obrigatórios) |
| `GatewayError` | Erro do gateway (`code`, `community`) ou falha de conexão |

```ts
import { HauzAPIError, RateLimitError, ErrorCodes } from "hauz.js"

try {
  await post.delete()
} catch (err) {
  if (err instanceof RateLimitError) console.log("tente de novo em", err.retryAfter, "s")
  else if (err instanceof HauzAPIError) {
    if (err.code === ErrorCodes.CommunityForbidden) console.log("sem permissão")
    console.log(err.status, err.code, err.description) // descrição documentada para ESTA rota
  } else throw err
}
```

Formato do corpo de erro da API:

```json
{ "code": 5, "message": "texto opcional", "timestamp": "2026-12-18T12:00:00Z" }
```

`error.blockedForApps` (HTTP 403 + `code 12`), `error.unauthenticated` (401) e `error.notFound` (404) são atalhos.

## Códigos gerais (`ErrorCodes`)

| Código | Constante | Significado |
|---|---|---|
| `1` | `Unauthenticated` | Precisa de login: token ausente, inválido ou invalidado. |
| `4` | `RateLimited` | Ratelimit atingido. |
| `5` | `InvalidArguments` | Argumentos faltando ou inválidos. |
| `6` | `ServerError` | Erro inesperado no servidor. |
| `7` | `ProfileRequired` | É preciso ter um perfil. |
| `8` | `InvalidOrganization` | Organização inválida ou sem acesso. |
| `9` | `InvalidCommunity` | Comunidade inválida, inexistente ou sem acesso. |
| `10` | `AutoModerated` | Bloqueado pela automoderação. |
| `11` | `PostNotFound` | A postagem não existe ou o app não pode vê-la. |
| `12` | `PlatformForbidden` | Sem permissão da plataforma (rota bloqueada para apps). |
| `14` | `CommunityForbidden` | Sem permissão da comunidade. |
| `15` | `AccountSuspended` | Conta suspensa ou banida. |
| `18` | `CommunitySuspended` | Organização ou comunidade suspensa. |
| `20` | `BlockedByAuthor` | O autor da postagem bloqueou o app. |
| `21` | `LimitReached` | Limite atingido (apps por comunidade, comunidades por app...). |
| `23` | `AppNotFound` | App inexistente ou privado sem autorização. |

Cada rota pode ter códigos próprios a partir de `1001`; **o mesmo número significa coisas diferentes em rotas diferentes**. `HauzAPIError.description` já resolve o significado pela rota; a tabela abaixo é a mesma usada pela biblioteca (`ROUTE_ERRORS`, `describeRouteError(method, path, code)`). Os códigos `400`, `404` e `409` das rotas de ordenação de comunidades e de regras são HTTP.

## Códigos por rota

### `POST /communities/:name/events`

| Código | Significado |
|---|---|
| `14` | Sem permissão da comunidade. |
| `1003` | Campos ou canal inválidos. |

### `POST /events/:id/attendees`

| Código | Significado |
|---|---|
| `1001` | Evento não existe ou não é visível. |
| `1002` | O evento já começou. |

### `DELETE /events/:id/attendees`

| Código | Significado |
|---|---|
| `1001` | Evento não existe. |

### `PATCH /events/:id`

| Código | Significado |
|---|---|
| `14` | Sem permissão da comunidade. |
| `1001` | Evento não existe. |
| `1002` | O evento já começou. |
| `1003` | Campos inválidos. |

### `POST /events/:id/start`

| Código | Significado |
|---|---|
| `14` | Sem permissão da comunidade. |
| `1001` | Evento não existe. |
| `1002` | O evento já começou. |

### `POST /media/video`

| Código | Significado |
|---|---|
| `1001` | Envio de vídeo indisponível no servidor (503). |

### `POST /posts`

| Código | Significado |
|---|---|
| `10` | Bloqueado pela automoderação. |
| `11` | Postagem pai inexistente ou invisível. |
| `14` | Sem permissão no canal. |
| `1001` | Dados inválidos (fragmento malformado...). |
| `1002` | Mais de 5000 caracteres de texto. |
| `1003` | O autor da postagem pai não aceita seus comentários. |
| `1004` | Postagem em comunidade sem channel_id. |

### `GET /posts/:id`

| Código | Significado |
|---|---|
| `11` | Não existe ou o app não pode vê-la. |

### `PATCH /posts/:id`

| Código | Significado |
|---|---|
| `12` | A postagem não é do app. |
| `1001` | Dados inválidos. |
| `1002` | Mais de 5000 caracteres. |
| `1003` | Tipo não editável (REPOST, GITHUB, EVENT). |
| `1004` | Postagem com enquete: só o título muda. |

### `DELETE /posts/:id`

| Código | Significado |
|---|---|
| `12` | A postagem não é do app. |
| `14` | Sem permissão da comunidade (eventos). |
| `1001` | Postagem não existe. |

### `POST /posts/:id/repost`

| Código | Significado |
|---|---|
| `14` | Sem permissão no canal (repostar de outra comunidade exige Repostar/citar de outras comunidades). |

### `POST /posts/:id/quote`

| Código | Significado |
|---|---|
| `1001` | Dados inválidos. |
| `1002` | Mais de 5000 caracteres. |

### `POST /posts/:id/like`

| Código | Significado |
|---|---|
| `1001` | O app já votou. |

### `PATCH /posts/:id/like`

| Código | Significado |
|---|---|
| `1001` | O app não votou. |
| `1002` | O tipo já era esse. |

### `DELETE /posts/:id/like`

| Código | Significado |
|---|---|
| `1001` | O app não votou. |

### `POST /posts/:id/polls/:fragment/vote`

| Código | Significado |
|---|---|
| `1001` | Fragmento não existe ou não é enquete. |
| `1002` | Opção não é dessa enquete. |
| `1003` | O app já votou. |
| `1004` | A enquete já acabou. |

### `GET /posts/:id/polls/:fragment/votes`

| Código | Significado |
|---|---|
| `1001` | Fragmento não existe ou não é enquete. |
| `1002` | Resultado ainda oculto. |

### `POST /posts/:id/report`

| Código | Significado |
|---|---|
| `1002` | Já existe uma denúncia em aberto para esse alvo. |

### `GET /profiles/:username`

| Código | Significado |
|---|---|
| `1001` | Perfil não existe, não é visível ao app ou está suspenso (404). |

### `GET /profiles/:username/followers`

| Código | Significado |
|---|---|
| `1001` | Perfil não existe. |
| `1002` | Relações ocultas ou perfil privado. |

### `GET /profiles/:username/follows`

| Código | Significado |
|---|---|
| `1001` | Perfil não existe. |
| `1002` | Relações ocultas ou perfil privado. |

### `GET /profiles/:username/following/:other`

| Código | Significado |
|---|---|
| `1001` | Algum dos perfis não existe. |
| `1002` | Perfil privado ou com relações ocultas. |

### `POST /profiles/:username/follow-requests/:requester/accept`

| Código | Significado |
|---|---|
| `1001` | Perfil ou pedido não existe. |

### `DELETE /profiles/:username/follow-requests/:requester`

| Código | Significado |
|---|---|
| `1001` | Perfil ou pedido não existe. |

### `GET /profiles/:username/acknowledgments`

| Código | Significado |
|---|---|
| `1001` | Perfil não existe. |
| `1002` | Perfil privado. |

### `POST /profiles/:username/acknowledgments`

| Código | Significado |
|---|---|
| `1001` | Perfil não existe. |
| `1003` | Não são amigos ou o perfil não aceita. |

### `POST /profiles/:username/acknowledgments/:id/comment`

| Código | Significado |
|---|---|
| `1003` | Não são amigos ou o perfil não aceita. |
| `1004` | Reconhecimento não existe ou não foi aprovado. |

### `POST /profiles/:username/report`

| Código | Significado |
|---|---|
| `1002` | Já existe denúncia em aberto. |

### `GET /feed`

| Código | Significado |
|---|---|
| `5` | tab inválida. |

### `GET /search/posts`

| Código | Significado |
|---|---|
| `5` | Parâmetros inválidos. |

### `GET /communities/search`

| Código | Significado |
|---|---|
| `5` | q ou limit inválido. |

### `PUT /user/me/feed-mutes`

| Código | Significado |
|---|---|
| `5` | Alvo inexistente. |

### `PATCH /user/profile/acknowledgments/:id/approve`

| Código | Significado |
|---|---|
| `1001` | Reconhecimento não existe ou não é do app. |

### `PATCH /user/profile/acknowledgments/:id/unapprove`

| Código | Significado |
|---|---|
| `1001` | Reconhecimento não existe ou não é do app. |

### `DELETE /user/profile/acknowledgments/:id`

| Código | Significado |
|---|---|
| `1001` | Reconhecimento não existe ou não é do app. |

### `PATCH /communities`

| Código | Significado |
|---|---|
| `400` | before e after juntos ou nenhum, ou a mesma comunidade. |
| `404` | A comunidade não está na lista. |

### `GET /communities/:name`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente. |

### `PATCH /communities/:name`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |
| `1001` | Nome em uso ou reservado. |

### `POST /communities/:name/leave`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente. |

### `PUT /communities/:name/avatar`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |

### `PUT /communities/:name/banner`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |

### `GET /communities/:name/sidebar`

| Código | Significado |
|---|---|
| `14` | Não vê nenhum canal (ou o canal pedido). |

### `POST /communities/:name/channels/:id/seen`

| Código | Significado |
|---|---|
| `1001` | Canal não existe ou não é visível. |

### `GET /communities/:name/channels`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente. |

### `POST /communities/:name/channels`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |

### `PATCH /communities/:name/channels`

| Código | Significado |
|---|---|
| `5` | Combinação inválida (categoria dentro de categoria, por exemplo). |
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |
| `1001` | Canal não existe. |

### `GET /communities/:name/channels/:id`

| Código | Significado |
|---|---|
| `1001` | Canal não existe ou o app não pode vê-lo. |

### `PATCH /communities/:name/channels/:id`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |

### `DELETE /communities/:name/channels/:id`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |

### `GET /communities/:name/channels/:id/permissions`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |

### `PATCH /communities/:name/channels/:id/permissions`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |

### `GET /communities/:name/channels/:id/feed`

| Código | Significado |
|---|---|
| `1001` | Canal não existe ou não visível. |

### `POST /communities/:name/roles`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |

### `PATCH /communities/:name/roles/:id`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |

### `DELETE /communities/:name/roles/:id`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |

### `POST /communities/:name/members/:username/roles`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |

### `DELETE /communities/:name/members/:username/roles`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |

### `DELETE /communities/:name/mod/post/:id`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |

### `POST /communities/:name/mod/post/:id/restore`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |

### `POST /communities/:name/mod/user/:username/ban`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |
| `1001` | Perfil não existe ou é o próprio app. |

### `POST /communities/:name/mod/user/:username/unban`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |
| `1001` | Perfil não existe ou é o próprio app. |

### `POST /communities/:name/mod/user/:username/kick`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |
| `1001` | Perfil não existe ou é o próprio app. |

### `POST /communities/:name/mod/user/:username/mute`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |
| `1001` | Perfil não existe ou é o próprio app. |

### `POST /communities/:name/mod/user/:username/unmute`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |
| `1001` | Perfil não existe ou é o próprio app. |

### `POST /communities/:name/mod/requests/:username/approve`

| Código | Significado |
|---|---|
| `1001` | Não há pedido desse perfil. |

### `POST /communities/:name/mod/requests/:username/reject`

| Código | Significado |
|---|---|
| `1001` | Não há pedido desse perfil. |

### `GET /communities/:name/rules`

| Código | Significado |
|---|---|
| `1001` | Canal não existe. |

### `PUT /communities/:name/rules`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |

### `POST /communities/:name/rules/accept`

| Código | Significado |
|---|---|
| `409` | As regras mudaram: leia de novo e aceite a nova versão. |

### `GET /communities/:name/feed`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente. |

### `POST /communities/:name/apps/:id`

| Código | Significado |
|---|---|
| `5` | App já instalado. |
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |
| `21` | Limite: 20 apps na comunidade, ou o app já está em 40 comunidades (130 se verificado). |
| `23` | App inexistente ou privado sem autorização. |

### `DELETE /communities/:name/apps/:id`

| Código | Significado |
|---|---|
| `9` | Comunidade inexistente ou sem acesso. |
| `14` | Sem permissão da comunidade. |
| `18` | Comunidade suspensa. |
| `23` | O app não está instalado. |

## Erros do gateway

Veja [Gateway](gateway.md#erros-do-gateway-gatewayerror): `GatewayErrorCodes` (1–4) e códigos de fechamento (4001, 4002, 1013).
