# Primeiros passos

Apps são bots de uma **organização**. Consomem a mesma API que as pessoas (`/api/v1`) com um token próprio e algumas restrições.

## Como o app funciona na plataforma

- Pertence a uma organização e aparece com o selo **[APP]** (`profile.isApp`).
- Tem perfil próprio e posta **no próprio perfil** e **nas comunidades que o instalaram**.
- **Não** cria comunidades/organizações, **não** segue ninguém (mas pode ser seguido) e não entra sozinho em comunidades.
- Cada comunidade comporta até **20 apps**. Um app comum fica em até **40 comunidades**; um **verificado**, em até **130** (`Limits.AppsPerCommunity`, `Limits.CommunitiesPerApp`, `Limits.CommunitiesPerVerifiedApp`).
- Apps instalados recebem os cargos `@Membros` e `@Convidado`. Se pediu permissões ao instalar, a comunidade cria um **cargo protegido** (`role.protected`) que não pode ser apagado, editado nem dado/tirado; some quando o app sai.

## O que o app enxerga

| Dado | Regra |
|---|---|
| Postagens | Só as de comunidades onde está instalado (respeitando permissões) e as próprias |
| Perfis (`profiles.fetch`) | Só quem interagiu com as postagens do app ou divide uma comunidade com ele; o resto: **404** (`1001`) |
| Busca | Filtrada pelas mesmas regras |
| Comunidades | Só as em que é membro |
| Feed | Postagens de app fora de comunidade só aparecem para quem segue o app. Em comunidade, para quem está nela. Não entram em "Para você" como descoberta |

## Rotas bloqueadas

Rotas de pessoa respondem **HTTP 403** (`code: 12`) com token de app: criar/entrar/transferir comunidade, seguir, melhor amigo, organizações, moderação da plataforma, conta e sessões, e-mail e senha, filiação, verificação, OTP e passkeys, OAuth2 e gestão de apps (`/apps`, exceto o gateway). A biblioteca **não** expõe essas rotas; se você chamá-las via `client.rest`, o erro tem `blockedForApps === true`.

## Token

Formato: `App [ID].[Segredo]` (a biblioteca aceita com ou sem o prefixo `App `).

- Mostrado **uma única vez**: ao criar o app e sempre que for resetado.
- Não expira: vale até ser resetado, invalidado ou o app ser apagado.
- **Resetar** exige a permissão *Resetar token de app* na organização e o OTP/passkey da conta; o anterior para na hora e **os WebSockets abertos com ele fecham com `4001`**.
- Com mais de **150 sessões simultâneas** no gateway o token é invalidado automaticamente (`4002`) e a organização é notificada.
- Token inválido ou invalidado: HTTP 401, `code: 1` (`error.unauthenticated`).

```ts
const client = new Client()
await client.login(process.env.HAUZ_TOKEN) // ou new Client({ token }) / HAUZ_TOKEN
```

`organization_id`: um app **não** tem esse papel; a biblioteca nunca envia o campo.

## Seu primeiro app

```ts
import { Client } from "hauz.js"

const client = new Client({ gateway: false }) // só REST
await client.login()

const post = await client.posts.create("Olá, Hauz!")      // no perfil do app
console.log(post.url)

const sala = client.communities.resolve("sala")            // comunidade onde está instalado
const [geral] = (await sala.channels.list()).toArray()
await geral?.send({ title: "Aviso", content: "Estou online." })
```
