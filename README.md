# hauzdev.js

Biblioteca TypeScript para programar **apps (bots) do [Hauz.dev](https://hauz.dev)**: cobre todas as rotas da API de apps, o gateway em tempo real, os erros documentados e os limites da plataforma, com tipos completos.

```ts
import { Client, NotificationFlagsBitField } from "hauzdev.js"

const client = new Client({
  // Receber menções e novos comentários/postagens da comunidade "sala".
  notifications: new NotificationFlagsBitField(["Mention"]).bitfield,
  communities: { sala: 3 },
})

client.on("ready", () => console.log(`Online como @${client.user.username}`))

client.on("notification", async (n) => {
  if (n.type === "MENTION") {
    const post = await n.fetchPost()
    await post.reply("Oi! Eu sou um app 👋")
  }
})

client.on("commentCreate", (comment) => console.log(`${comment.author} comentou: ${comment.content}`))

await client.login(process.env.HAUZ_TOKEN)
```

## Instalação

```bash
bun add hauzdev.js        # ou: npm i hauzdev.js
```

Requer Bun ≥ 1.1 ou Node ≥ 20. O gateway usa o pacote `ws` (cabeçalho `Authorization` no WebSocket).

## Começando

1. Crie o app em [hauz.dev/apps](https://hauz.dev/apps) e **copie o token** (ele só aparece uma vez). Guarde-o em uma variável de ambiente (`HAUZ_TOKEN`), nunca no código.
2. Peça para instalarem o app em uma comunidade: `https://hauz.dev/apps/<username>/invite`.
3. Rode o código acima.

## Guias

| Guia | Conteúdo |
|---|---|
| [Primeiros passos](docs/getting-started.md) | Token, regras do app, o que ele enxerga, rotas bloqueadas |
| [Cliente e eventos](docs/client.md) | `Client`, opções, todos os eventos |
| [Gateway](docs/gateway.md) | Notificações, comunidades, reconexão, códigos de fechamento |
| [Postagens](docs/posts.md) | Criar, editar, comentar, votar, enquetes, builders, mídia |
| [Comunidades](docs/communities.md) | Canais, cargos, membros, regras, apps, eventos |
| [Moderação](docs/moderation.md) | Ban, mute, kick, pedidos, denúncias, auditoria |
| [Perfis e conta](docs/profiles.md) | Perfis, relações, reconhecimentos, `client.user` |
| [Permissões e flags](docs/permissions.md) | `PermissionsBitField`, flags de notificação e de eventos |
| [Erros](docs/errors.md) | Classes de erro, **todos** os códigos gerais e por rota |
| [REST e IDs](docs/rest.md) | Ratelimit, IDs de 64 bits, paginação, chamadas diretas |
| [Referência de rotas](docs/routes.md) | Cada rota da API → método da biblioteca |

Exemplos em [`examples/`](examples).

## Conceitos

- **IDs são texto.** Snowflakes passam de `Number.MAX_SAFE_INTEGER`; a biblioteca os devolve como `string` e aceita `string | number | bigint` nas entradas.
- **camelCase.** Campos da API (`created_at`) viram propriedades (`createdAt`, já como `Date`).
- **Gerenciadores no cliente:** `client.posts`, `client.profiles`, `client.communities`, `client.feed`, `client.search`, `client.events`, `client.media`.
- **Estruturas com ações:** um `Post` tem `reply()`, `like()`, `edit()`…; uma `Community` tem `channels`, `roles`, `members`, `moderation`, `rules`, `apps`, `events`.
- **Validação antes de enviar.** Limites documentados (5000 caracteres de texto, 2–10 opções de enquete, 1–525600 minutos de mute…) lançam `HauzValidationError` sem gastar requisição.
- **Ratelimit automático.** Em HTTP 429 a biblioteca espera `end_at` e repete (configurável).

```ts
// Uma comunidade, sem chamada de API, e todas as suas áreas:
const sala = client.communities.resolve("sala")
const canais = await sala.channels.list()
await canais.find((c) => c.name === "geral")?.send("Bom dia!")
await sala.moderation.mute("spammer", 60, "Flood")
```

## Scripts

```bash
bun test            # testes (servidor falso local)
bun run typecheck   # tsc --noEmit
bun run build       # dist/ (JS + .d.ts)
```
