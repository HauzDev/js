# Comunidades

`client.communities` lista e busca; `client.communities.resolve(nome)` devolve uma `Community` **sem chamar a API**, com os gerenciadores já presos a ela.

```ts
const sala = client.communities.resolve("sala")
await sala.fetch()          // completa name/description/visibility/me
sala.channels; sala.roles; sala.members; sala.moderation; sala.rules; sala.apps; sala.events
```

## Listar, buscar, ordenar

```ts
const todas = await client.communities.list()            // Collection<nome, Community>
const achadas = await client.communities.search("go", 10) // q: 1–100 · limit 1–50 · code 5 se inválido
await client.communities.reorder({ community: "sala", before: "golang" }) // exatamente um entre before/after
```

`reorder`: `400` (before e after juntos ou nenhum, ou a mesma comunidade), `404` (não está na lista).

## Dados e ajustes

```ts
await sala.edit({ description: "Nova descrição" }) // Gerenciar comunidade (descrição, ≤ 700 bytes) · Admin (nome, visibilidade)
await sala.edit({ name: "sala2", visibility: "PRIVATE" })   // this.name é atualizado
await sala.setAvatar("./avatar.png")   // Gerenciar comunidade
await sala.setBanner(buffer, "image/png")
await sala.fetchSidebar({ channelId: 77 }) // 14: não vê nenhum canal
await sala.markSeen()
await sala.leave()   // desinstala e apaga o cargo protegido
```

Erros: `9` comunidade inexistente/sem acesso · `14` sem permissão · `18` comunidade suspensa · `1001` (edit) nome em uso ou reservado. Deixar de ser `PRIVATE` aceita os pedidos pendentes.

## Canais (`community.channels`)

| Método | Rota | Permissão |
|---|---|---|
| `list()` | `GET /channels` | |
| `fetch(id)` | `GET /channels/:id` | `1001` se não existe/não visível |
| `create({ name, type, parentId?, url? })` | `POST /channels` | Gerenciar canais (e na categoria pai) |
| `move({ channelId, beforeId?, afterId?, parentId?, root? })` | `PATCH /channels` | Gerenciar canais · `5` combinação inválida · `1001` |
| `edit(id, { name?, parentId? })` | `PATCH /channels/:id` | Gerenciar canais |
| `delete(id)` | `DELETE /channels/:id` | Gerenciar canais |
| `fetchPermissions(id)` | `GET /channels/:id/permissions` | Gerenciar canais no canal |
| `setPermission(id, { roleId \| profileId, allowed, denied })` | `PATCH /channels/:id/permissions` | só concede o que o app tem; alvo abaixo do app; `0/0` remove (devolve `null`) |
| `fetchFeed(id, page)` | `GET /channels/:id/feed` | `1001` |
| `markSeen(id)` | `POST /channels/:id/seen` | `1001` |

Tipos (`ChannelType`): `1` fórum, `2` categoria (não vai dentro de categoria), `3` link (`url`, sem postagens). `channel.permissions` são as permissões **efetivas** do app (`channel.permissionsField`).

```ts
const cat = await sala.channels.create({ name: "Geral", type: ChannelType.Category })
const ch = await sala.channels.create({ name: "avisos", type: ChannelType.Forum, parentId: cat.id })
await ch.send("Canal criado!")
await sala.channels.setPermission(ch.id, { roleId: "55", allowed: PermissionFlags.Post, denied: PermissionFlags.Pin })
```

## Cargos (`community.roles`)

```ts
const r = await sala.roles.create({ name: "Mod", position: 10, permissions: new PermissionsBitField(["DeleteOthersPosts"]).bitfield, color: 0xff0000, hoist: true })
await r.edit({ name: "Moderador" })
await r.delete()
```

`position` de 1 a 253 (menor = mais alto) e abaixo do cargo mais alto do app; sem permissões que o app não tem. Posições reservadas (`RolePosition`): `0` dono, `253` cargo de app, `254` membro, `255` convidado. Cargo de dono não muda; nos de membro/convidado só `permissions` muda; **cargos protegidos de app** não são editados nem apagados. Exige *Gerenciar cargos*.

## Membros (`community.members`)

```ts
const membros = await sala.members.list({ limit: 50 })   // Collection<username, Member>
await sala.members.addRole("maria", roleId)    // cargo abaixo do mais alto do app; sem cargo de dono/de app
await sala.members.removeRole("maria", roleId) // não pode tirar de si o único cargo que concede uma permissão
```

`member.mutedUntil`/`mutedRemainingSeconds` só aparecem para quem gerencia membros.

## Regras (`community.rules`)

```ts
const { community, channel } = await sala.rules.fetch({ channelId: 77 }) // 1001: canal não existe
await sala.rules.set(new RulesBuilder().addRule("Respeito", "Seja gentil"))           // Gerenciar comunidade
await sala.rules.set([{ title: "Spam" }], { channelId: 77 })                          // Gerenciar canais
await sala.rules.accept({ communityVersion: community.version })                      // 409: regras mudaram
```

Cada mudança sobe a versão e obriga a aceitar de novo.

## Apps instalados (`community.apps`)

```ts
await sala.apps.list()              // Gerenciar apps
await sala.apps.install(appId, perms) // 21 limite · 23 app inexistente/privado · 5 já instalado
await sala.apps.uninstall(appId)    // 23: não está instalado
```

Limites: 20 apps por comunidade; 40 comunidades por app (130 se verificado).

## Eventos e feed

`sala.events.list()`, `sala.events.create(...)` (veja [Postagens](posts.md#eventos-postagens-do-tipo-event)), `sala.fetchFeed()`.
