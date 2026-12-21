# Moderação

`community.moderation`. Ações em pessoas só atingem quem está **abaixo do app na hierarquia** (o dono nunca é alvo) e ficam na **auditoria**. Motivos: até 500 caracteres.

| Método | Rota | Permissão | Erros específicos |
|---|---|---|---|
| `hidePost(id)` | `DELETE /mod/post/:id` | Apagar postagens de outros | |
| `restorePost(id)` | `POST /mod/post/:id/restore` | Apagar postagens de outros | só restaura o que a comunidade ocultou |
| `ban(user, reason?)` | `POST /mod/user/:u/ban` | Gerenciar membros | `1001` perfil não existe ou é o próprio app |
| `unban(user, reason?)` | `POST /mod/user/:u/unban` | Gerenciar membros | `1001` |
| `kick(user, reason?)` | `POST /mod/user/:u/kick` | Gerenciar membros | `1001` |
| `mute(user, minutos, reason?)` | `POST /mod/user/:u/mute` | Gerenciar membros | `1001`; minutos 1–525600 |
| `unmute(user, reason?)` | `POST /mod/user/:u/unmute` | Gerenciar membros | `1001` |
| `fetchBans(page)` | `GET /mod/bans` | Gerenciar membros | |
| `fetchRequests(page)` | `GET /mod/requests` | Gerenciar membros | pedidos para comunidade privada |
| `approveRequest(user)` | `POST /mod/requests/:u/approve` | Gerenciar membros | `1001` não há pedido |
| `rejectRequest(user)` | `POST /mod/requests/:u/reject` | Gerenciar membros | `1001` |
| `fetchReports({ status })` | `GET /mod/reports` | Apagar postagens de outros | `OPEN` (padrão), `RESOLVED`, `DISMISSED` |
| `resolveReport(id, status, note?)` | `PATCH /mod/reports/:id` | Apagar postagens de outros | não tira da fila da plataforma |
| `fetchAuditLogs(page)` | `GET /audit-logs` | Ver auditoria | `metadata` vem também interpretado em `data` |

Todas podem falhar com `9` (comunidade inexistente/sem acesso), `14` (sem permissão da comunidade) e `18` (comunidade suspensa).

```ts
const mod = client.communities.resolve("sala").moderation
await mod.mute("spammer", 60, "Flood")
for (const rep of await mod.fetchReports()) {
  if (rep.post) await mod.hidePost(rep.postId)
  await mod.resolveReport(rep.id, "RESOLVED", "Removido")
}
```

Atalhos: `post.hide()`, `post.restore()`, `member.ban()/kick()/mute()/unmute()`.
