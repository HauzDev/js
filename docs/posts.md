# Postagens

O app só posta **no próprio perfil** e **em comunidades que o instalaram**. Acesso: `client.posts` e métodos do `Post`.

## Criar

```ts
await client.posts.create("Olá!")                                              // perfil do app
await client.posts.create({ title: "Aviso", content: "Texto", community: "sala", channelId: 77 })
await client.posts.create(new PostBuilder().setContent("Resposta").setParent("291034857736212480"))
await post.reply("Comentário")                                                  // usa o canal da postagem pai
await channel.send("Mensagem")                                                  // em um Channel
```

`PostOptions`: `title` (≤ 300), `content` (texto), `poll`, `images`, `data` (fragmentos manuais), `parentId` (comentário), `community` + `channelId` (obrigatórios juntos; comentários usam o canal do pai).

Limites validados antes de enviar (`HauzValidationError`): título 300; texto total 5000; enquete 2–10 opções, duração 1–50400 min; ao menos um fragmento.

### Enquetes

```ts
const poll = new PollBuilder().setTitle("Qual linguagem?").addOptions("Go", "Rust").setDuration(1440)
const post = await client.posts.create({ content: "Votem!", poll })
const fragment = post.polls[0]!

await post.votePoll(fragment.id, fragment.options[0]!.id)
const res = await post.fetchPollResults(fragment.id) // { total, ended, options: [...] }
```

`votes` só aparece para quem votou, o autor, ou depois do fim.

### Imagens

```ts
const img = await client.media.uploadImage("./foto.png")       // caminho, Blob, Buffer, ArrayBuffer
await client.posts.create(new PostBuilder().setContent("Foto").addImage(img.id)) // use em até 24 h
```

`media.uploadFile(file, "main.go")` envia o arquivo de um fragmento `FILE`; `media.uploadVideo(file)` envia MP4/WebM (sem áudio vira GIF).

### Erros de `create`

| Código | Significado |
|---|---|
| `1001` | Dados inválidos (fragmento malformado...) |
| `1002` | Mais de 5000 caracteres de texto |
| `1003` | O autor da postagem pai não aceita seus comentários |
| `1004` | Postagem em comunidade sem `channel_id` |
| `10` | Bloqueado pela automoderação |
| `14` | Sem permissão no canal |
| `11` | Postagem pai inexistente ou invisível |
| `20` | O autor da postagem bloqueou o app |

## Ler

```ts
const post = await client.posts.fetch("291034857736212480")   // 11 se não existe ou não visível
const comments = await post.fetchComments({ page: 0, limit: 50 }) // do mais antigo ao mais novo
```

Campos úteis de `Post`: `id`, `title`, `type` (`POST`, `REPOST`, `QUOTE`, `EVENT`, `GITHUB`), `content` (texto unido), `fragments`, `polls`, `author` (`Profile`), `community`, `communityChannel`, `score`, `myVote`, `parentId`, `isComment`, `isOwn`, `url`, `createdAt`, `updatedAt`.

## Editar e apagar

```ts
await post.edit({ title: "Novo", content: "Texto novo" })   // data/content/poll substituem todos os fragmentos
await post.delete()
```

| Erro (`PATCH`) | Significado |
|---|---|
| `1001` | Dados inválidos |
| `1002` | Mais de 5000 caracteres |
| `1003` | Tipo não editável (`REPOST`, `GITHUB`, `EVENT`) |
| `1004` | Postagem com enquete: só o título muda |
| `12` | A postagem não é do app |

`DELETE`: `1001` não existe · `12` não é do app · `14` sem permissão (eventos de comunidade exigem *Gerenciar eventos*).

## Repost e citação

```ts
await post.repost()                                          // no perfil
await post.repost({ community: "sala", channelId: 77 })      // channelId obrigatório com community
await post.quote({ content: "Concordo", community: "sala", channelId: 77 })
```

Postagem de comunidade privada só pode ser repostada na própria comunidade (ou no perfil). Repostar de outra comunidade exige *Repostar/citar de outras comunidades* (erro `14`). `EVENT` não é aceito em citações. Erros de `quote`: `1001` dados inválidos, `1002` > 5000.

## Votos

```ts
await post.like("UPVOTE")        // 1001: já votou
await post.changeVote("DOWNVOTE") // 1001: não votou · 1002: o tipo já era esse
await post.removeVote()           // 1001: não votou
```

## Denúncia e histórico

```ts
await post.report("SPAM", "detalhes")  // 1002: já existe denúncia em aberto
await post.markSeen()
await client.posts.markManySeen([id1, id2]) // até 100
```

Motivos: `SPAM`, `HARASSMENT`, `HATE`, `SEXUAL`, `VIOLENCE`, `ILLEGAL`, `IMPERSONATION`, `OTHER` (`ReportReason`); `details` até 1000.

## Feed e busca

```ts
await client.feed.fetch({ tab: "communities", page: 0, limit: 20 }) // tab inválida → code 5
await client.search.posts("go", { community: "sala", channelId: 77, limit: 10 })
await client.search.comments("go")
await client.search.profiles("maria")
```

Abas: `""` (Para você), `following`, `friends`, `communities`, `profile`. A paginação do feed continua sem repetir (`page=0` começa do topo). `q` tem de 1 a 100 caracteres.

## Eventos (postagens do tipo `EVENT`)

```ts
const ev = await client.communities.resolve("sala").events.create(
  new EventBuilder().setTitle("Meetup").setStartsAt(new Date("2027-01-15T22:00:00Z")).setLocation("Online").setChannel(77),
)
const eventId = ev.eventFragment!.id
await client.events.attend(eventId)       // 1001 não existe/não visível · 1002 já começou
await client.events.unattend(eventId)
await client.events.edit(eventId, { title: "Meetup #2" })   // Gerenciar eventos · 1003 inválido
await client.events.start(eventId)                          // inscritos recebem EVENT_STARTED
```

Limites: título ≤ 200, descrição ≤ 2000, local ≤ 200, início no futuro e em até 365 dias.
