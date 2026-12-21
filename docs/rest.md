# REST, ratelimit, IDs e paginação

Base: `https://hauz.dev/api/v1` (`baseURL`). Corpo e resposta em JSON. O token vai no cabeçalho `Authorization: App ID.SEGREDO`.

## Chamadas diretas

Tudo tem helper, mas `client.rest` serve para rotas novas:

```ts
const res = await client.rest.get<{ id: string }>("/user/me")
await client.rest.post("/posts/seen", { post_ids: ["1", "2"] })
await client.rest.request({ method: "GET", path: "/feed", query: { page: 0 } })
```

Para enviar um ID como **inteiro** de 64 bits no corpo, use `intId("291034857736212480")`; sem isso o ID iria como texto.

## Ratelimit

O limite é **individual por app** (por token). Ao passar, a API responde HTTP `429`:

```json
{ "code": 4, "end_at": 1797208212000, "timestamp": "2026-12-18T12:00:00Z" }
```

`end_at` (Unix em ms) é quando a próxima requisição volta a ser aceita; o mesmo tempo, em segundos, vem em `Retry-After`. **Os valores podem mudar:** a biblioteca usa sempre `end_at`, nunca números fixos.

| Opção (`rest`) | Padrão | Efeito |
|---|---|---|
| `retryOnRateLimit` | `true` | Espera `end_at` e repete a requisição |
| `maxRateLimitRetries` | `3` | Repetições por requisição |
| `maxRateLimitWait` | `60000` ms | Espera maior que isso lança `RateLimitError` na hora |
| `timeout` | `15000` ms | Tempo por requisição (`HTTPError`) |
| `fetch` | `fetch` global | Implementação customizada |

Cada 429 emite `client.on("rateLimit", info)` (com `willRetry`). Sem retentativa, o erro é `RateLimitError` (`endAt: Date`, `retryAfter: number` em segundos).

## IDs (snowflake)

IDs são inteiros de 64 bits e passam de `Number.MAX_SAFE_INTEGER`. A biblioteca:

- lê as respostas com um parser que **transforma inteiros de 16+ dígitos em texto** (`parseJSON`);
- trata todo ID como `string` (`Snowflake`) e aceita `string | number | bigint` nas entradas (`SnowflakeResolvable`);
- envia IDs de corpo (`parent_id`, `channel_id`, `role_id`, `option_id`…) como inteiros e IDs de caminho como texto; `post_ids` vai como texto, conforme a API.

IDs não numéricos lançam `TypeError` antes de qualquer requisição.

## Paginação

Listas aceitam `page` (a partir de 0) e `limit` (padrão 20, máximo 50):

```ts
const page0 = await post.fetchComments({ page: 0, limit: 50 })
```

Feeds (`client.feed`, `channel.fetchFeed`, `community.fetchFeed`) são **cursor no servidor**: `page=0` começa do topo e `page=1, 2…` continuam sem repetir (o servidor lembra o que já enviou por 6 h). Uma página pode vir com menos itens que `limit`; **vazia = acabou**.

## Uploads

`setAvatar`, `setBanner` e `media.*` aceitam `Blob`/`File`, `ArrayBuffer`, `Uint8Array`/`Buffer` ou um **caminho de arquivo**; o corpo da requisição é o próprio arquivo (não JSON). O tipo de conteúdo vem do `Blob`, da extensão ou do segundo argumento.
