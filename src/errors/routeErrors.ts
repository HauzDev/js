/**
 * Códigos de erro **próprios de cada rota** (a partir de `1001`, e alguns gerais
 * relevantes), conforme a documentação. O mesmo número significa coisas
 * diferentes em rotas diferentes — por isso a consulta é por método + caminho.
 */
export type RouteErrorTable = Record<number, string>

export interface RouteErrorEntry {
  method: string
  /** Padrão do caminho, com `:param`. */
  route: string
  errors: RouteErrorTable
}

const C = {
  9: "Comunidade inexistente ou sem acesso.",
  14: "Sem permissão da comunidade.",
  18: "Comunidade suspensa.",
}

export const ROUTE_ERRORS: RouteErrorEntry[] = [
  // ---- Eventos
  { method: "POST", route: "/communities/:name/events", errors: { 1003: "Campos ou canal inválidos.", 14: C[14] } },
  { method: "POST", route: "/events/:id/attendees", errors: { 1001: "Evento não existe ou não é visível.", 1002: "O evento já começou." } },
  { method: "DELETE", route: "/events/:id/attendees", errors: { 1001: "Evento não existe." } },
  { method: "PATCH", route: "/events/:id", errors: { 1001: "Evento não existe.", 1002: "O evento já começou.", 1003: "Campos inválidos.", 14: C[14] } },
  { method: "POST", route: "/events/:id/start", errors: { 1001: "Evento não existe.", 1002: "O evento já começou.", 14: C[14] } },
  // ---- Mídia
  { method: "POST", route: "/media/video", errors: { 1001: "Envio de vídeo indisponível no servidor (503)." } },
  // ---- Postagens
  {
    method: "POST",
    route: "/posts",
    errors: {
      1001: "Dados inválidos (fragmento malformado...).",
      1002: "Mais de 5000 caracteres de texto.",
      1003: "O autor da postagem pai não aceita seus comentários.",
      1004: "Postagem em comunidade sem channel_id.",
      10: "Bloqueado pela automoderação.",
      14: "Sem permissão no canal.",
      11: "Postagem pai inexistente ou invisível.",
    },
  },
  { method: "GET", route: "/posts/:id", errors: { 11: "Não existe ou o app não pode vê-la." } },
  {
    method: "PATCH",
    route: "/posts/:id",
    errors: {
      1001: "Dados inválidos.",
      1002: "Mais de 5000 caracteres.",
      1003: "Tipo não editável (REPOST, GITHUB, EVENT).",
      1004: "Postagem com enquete: só o título muda.",
      12: "A postagem não é do app.",
    },
  },
  { method: "DELETE", route: "/posts/:id", errors: { 1001: "Postagem não existe.", 12: "A postagem não é do app.", 14: "Sem permissão da comunidade (eventos)." } },
  { method: "POST", route: "/posts/:id/repost", errors: { 14: "Sem permissão no canal (repostar de outra comunidade exige Repostar/citar de outras comunidades)." } },
  { method: "POST", route: "/posts/:id/quote", errors: { 1001: "Dados inválidos.", 1002: "Mais de 5000 caracteres." } },
  { method: "POST", route: "/posts/:id/like", errors: { 1001: "O app já votou." } },
  { method: "PATCH", route: "/posts/:id/like", errors: { 1001: "O app não votou.", 1002: "O tipo já era esse." } },
  { method: "DELETE", route: "/posts/:id/like", errors: { 1001: "O app não votou." } },
  {
    method: "POST",
    route: "/posts/:id/polls/:fragment/vote",
    errors: { 1001: "Fragmento não existe ou não é enquete.", 1002: "Opção não é dessa enquete.", 1003: "O app já votou.", 1004: "A enquete já acabou." },
  },
  { method: "GET", route: "/posts/:id/polls/:fragment/votes", errors: { 1001: "Fragmento não existe ou não é enquete.", 1002: "Resultado ainda oculto." } },
  { method: "POST", route: "/posts/:id/report", errors: { 1002: "Já existe uma denúncia em aberto para esse alvo." } },
  // ---- Perfis
  { method: "GET", route: "/profiles/:username", errors: { 1001: "Perfil não existe, não é visível ao app ou está suspenso (404)." } },
  { method: "GET", route: "/profiles/:username/followers", errors: { 1001: "Perfil não existe.", 1002: "Relações ocultas ou perfil privado." } },
  { method: "GET", route: "/profiles/:username/follows", errors: { 1001: "Perfil não existe.", 1002: "Relações ocultas ou perfil privado." } },
  { method: "GET", route: "/profiles/:username/following/:other", errors: { 1001: "Algum dos perfis não existe.", 1002: "Perfil privado ou com relações ocultas." } },
  { method: "POST", route: "/profiles/:username/follow-requests/:requester/accept", errors: { 1001: "Perfil ou pedido não existe." } },
  { method: "DELETE", route: "/profiles/:username/follow-requests/:requester", errors: { 1001: "Perfil ou pedido não existe." } },
  { method: "GET", route: "/profiles/:username/acknowledgments", errors: { 1001: "Perfil não existe.", 1002: "Perfil privado." } },
  { method: "POST", route: "/profiles/:username/acknowledgments", errors: { 1001: "Perfil não existe.", 1003: "Não são amigos ou o perfil não aceita." } },
  {
    method: "POST",
    route: "/profiles/:username/acknowledgments/:id/comment",
    errors: { 1003: "Não são amigos ou o perfil não aceita.", 1004: "Reconhecimento não existe ou não foi aprovado." },
  },
  { method: "POST", route: "/profiles/:username/report", errors: { 1002: "Já existe denúncia em aberto." } },
  // ---- Feed / busca
  { method: "GET", route: "/feed", errors: { 5: "tab inválida." } },
  { method: "GET", route: "/search/posts", errors: { 5: "Parâmetros inválidos." } },
  { method: "GET", route: "/communities/search", errors: { 5: "q ou limit inválido." } },
  // ---- Conta do app
  { method: "PUT", route: "/user/me/feed-mutes", errors: { 5: "Alvo inexistente." } },
  { method: "PATCH", route: "/user/profile/acknowledgments/:id/approve", errors: { 1001: "Reconhecimento não existe ou não é do app." } },
  { method: "PATCH", route: "/user/profile/acknowledgments/:id/unapprove", errors: { 1001: "Reconhecimento não existe ou não é do app." } },
  { method: "DELETE", route: "/user/profile/acknowledgments/:id", errors: { 1001: "Reconhecimento não existe ou não é do app." } },
  // ---- Comunidades
  { method: "PATCH", route: "/communities", errors: { 400: "before e after juntos ou nenhum, ou a mesma comunidade.", 404: "A comunidade não está na lista." } },
  { method: "GET", route: "/communities/:name", errors: { 9: "Comunidade inexistente." } },
  { method: "PATCH", route: "/communities/:name", errors: { 1001: "Nome em uso ou reservado.", ...C } },
  { method: "POST", route: "/communities/:name/leave", errors: { 9: "Comunidade inexistente." } },
  { method: "PUT", route: "/communities/:name/avatar", errors: C },
  { method: "PUT", route: "/communities/:name/banner", errors: C },
  { method: "GET", route: "/communities/:name/sidebar", errors: { 14: "Não vê nenhum canal (ou o canal pedido)." } },
  { method: "POST", route: "/communities/:name/channels/:id/seen", errors: { 1001: "Canal não existe ou não é visível." } },
  // ---- Canais
  { method: "GET", route: "/communities/:name/channels", errors: { 9: "Comunidade inexistente." } },
  { method: "POST", route: "/communities/:name/channels", errors: C },
  {
    method: "PATCH",
    route: "/communities/:name/channels",
    errors: { 5: "Combinação inválida (categoria dentro de categoria, por exemplo).", 1001: "Canal não existe.", ...C },
  },
  { method: "GET", route: "/communities/:name/channels/:id", errors: { 1001: "Canal não existe ou o app não pode vê-lo." } },
  { method: "PATCH", route: "/communities/:name/channels/:id", errors: C },
  { method: "DELETE", route: "/communities/:name/channels/:id", errors: C },
  { method: "GET", route: "/communities/:name/channels/:id/permissions", errors: C },
  { method: "PATCH", route: "/communities/:name/channels/:id/permissions", errors: C },
  { method: "GET", route: "/communities/:name/channels/:id/feed", errors: { 1001: "Canal não existe ou não visível." } },
  // ---- Cargos / membros
  { method: "POST", route: "/communities/:name/roles", errors: C },
  { method: "PATCH", route: "/communities/:name/roles/:id", errors: C },
  { method: "DELETE", route: "/communities/:name/roles/:id", errors: C },
  { method: "POST", route: "/communities/:name/members/:username/roles", errors: C },
  { method: "DELETE", route: "/communities/:name/members/:username/roles", errors: C },
  // ---- Moderação
  { method: "DELETE", route: "/communities/:name/mod/post/:id", errors: C },
  { method: "POST", route: "/communities/:name/mod/post/:id/restore", errors: C },
  ...["ban", "unban", "kick", "mute", "unmute"].map((a) => ({
    method: "POST",
    route: `/communities/:name/mod/user/:username/${a}`,
    errors: { 1001: "Perfil não existe ou é o próprio app.", ...C },
  })),
  { method: "POST", route: "/communities/:name/mod/requests/:username/approve", errors: { 1001: "Não há pedido desse perfil." } },
  { method: "POST", route: "/communities/:name/mod/requests/:username/reject", errors: { 1001: "Não há pedido desse perfil." } },
  // ---- Regras
  { method: "GET", route: "/communities/:name/rules", errors: { 1001: "Canal não existe." } },
  { method: "PUT", route: "/communities/:name/rules", errors: C },
  { method: "POST", route: "/communities/:name/rules/accept", errors: { 409: "As regras mudaram: leia de novo e aceite a nova versão." } },
  // ---- Feed da comunidade
  { method: "GET", route: "/communities/:name/feed", errors: { 9: "Comunidade inexistente." } },
  // ---- Apps
  {
    method: "POST",
    route: "/communities/:name/apps/:id",
    errors: {
      21: "Limite: 20 apps na comunidade, ou o app já está em 40 comunidades (130 se verificado).",
      23: "App inexistente ou privado sem autorização.",
      5: "App já instalado.",
      ...C,
    },
  },
  { method: "DELETE", route: "/communities/:name/apps/:id", errors: { 23: "O app não está instalado.", ...C } },
]

const compiled = ROUTE_ERRORS.map((e) => ({
  ...e,
  regex: new RegExp("^" + e.route.replace(/:[a-zA-Z_-]+/g, "[^/]+") + "/?$"),
}))

/**
 * Significado documentado de `code` para a rota `method path`, ou `undefined`.
 * Aceita caminho com query string.
 */
export function describeRouteError(method: string, path: string, code: number): string | undefined {
  const clean = path.split("?")[0] ?? path
  const m = method.toUpperCase()
  for (const e of compiled) {
    if (e.method === m && e.regex.test(clean) && e.errors[code]) return e.errors[code]
  }
  return undefined
}
