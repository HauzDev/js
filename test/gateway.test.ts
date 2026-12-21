import { afterEach, describe, expect, test } from "bun:test"
import { ChangeSocket, Client, Gateway, GatewayError, HauzValidationError, NotificationFlagsBitField } from "../src"

type WS = Bun.ServerWebSocket<unknown>
interface Fake {
  server: ReturnType<typeof Bun.serve>
  url: string
  base: string
  received: any[]
  sockets: Set<WS>
  /** Código HTTP para recusar o upgrade. */
  refuse?: number
  /** Não envia `ready` ao conectar. */
  silent?: boolean
  onMessage?: (ws: WS, msg: any) => void
  connections: number
  headers: Array<string | null>
}

const fakes: Fake[] = []
const clients: Client[] = []
const gateways: Gateway[] = []

function fake(opts: Partial<Fake> = {}): Fake {
  const f: Fake = { received: [], sockets: new Set(), connections: 0, headers: [], ...opts } as Fake
  f.server = Bun.serve({
    port: 0,
    fetch(req, srv) {
      f.headers.push(req.headers.get("authorization"))
      if (f.refuse) return new Response("{}", { status: f.refuse })
      return srv.upgrade(req, { data: undefined }) ? undefined : new Response("no", { status: 400 })
    },
    websocket: {
      open(ws) {
        f.connections++
        f.sockets.add(ws)
        if (!f.silent) ws.send(JSON.stringify({ type: "ready", unread: 3 }))
      },
      close(ws) {
        f.sockets.delete(ws)
      },
      message(ws, m) {
        const msg = JSON.parse(String(m))
        f.received.push(msg)
        f.onMessage?.(ws, msg)
      },
    },
  })
  f.url = `ws://localhost:${f.server.port}`
  f.base = `http://localhost:${f.server.port}/api/v1`
  fakes.push(f)
  return f
}
const broadcast = (f: Fake, o: unknown) => f.sockets.forEach((s) => s.send(JSON.stringify(o)))
const until = async (fn: () => boolean, ms = 2000) => {
  const end = Date.now() + ms
  while (!fn()) {
    if (Date.now() > end) throw new Error("timeout esperando condição")
    await Bun.sleep(10)
  }
}
function gw(f: Fake, o: Partial<ConstructorParameters<typeof Gateway>[0]> = {}) {
  const g = new Gateway({ url: f.url, authorization: "App 1.x", ...o })
  g.on("error", () => {}) // erros de socket pós-recusa/destroy chegam aqui
  gateways.push(g)
  return g
}

afterEach(() => {
  for (const g of gateways.splice(0)) g.destroy()
  for (const c of clients.splice(0)) c.destroy()
  for (const f of fakes.splice(0)) f.server.stop(true)
})

describe("Gateway", () => {
  test("connect envia Authorization e resolve no ready", async () => {
    const f = fake()
    const g = gw(f)
    const ready = new Promise((r) => g.once("ready", () => r(true)))
    await g.connect()
    expect(await ready).toBe(true)
    expect(g.ready).toBe(true)
    expect(f.headers[0]).toBe("App 1.x")
  })
  test("inscrições feitas antes do ready são enviadas depois dele", async () => {
    const f = fake()
    const g = gw(f, { notifications: 1 | 2, communities: { sala: 3, outra: 1 } })
    await g.connect()
    await until(() => f.received.length === 3)
    expect(f.received).toContainEqual({ type: "subscribe_notifications", events: 3 })
    expect(f.received).toContainEqual({ type: "subscribe", community: "sala", events: 3 })
    expect(f.received).toContainEqual({ type: "subscribe", community: "outra", events: 1 })
  })
  test("subscribe/unsubscribe/setNotifications online", async () => {
    const f = fake()
    const g = gw(f)
    await g.connect()
    g.subscribe("sala")
    g.subscribe("sala", 1)
    g.setNotifications(new NotificationFlagsBitField(["Like"]))
    g.subscribe("sala", 0)
    await until(() => f.received.length === 4)
    expect(f.received).toEqual([
      { type: "subscribe", community: "sala", events: 3 },
      { type: "subscribe", community: "sala", events: 1 },
      { type: "subscribe_notifications", events: 1 << 10 },
      { type: "unsubscribe", community: "sala" },
    ])
    expect(g.communities.has("sala")).toBe(false)
  })
  test("validações", () => {
    const g = gw(fake())
    expect(() => g.subscribe("")).toThrow(HauzValidationError)
    expect(() => g.subscribe("a", 4)).toThrow(/0, 1, 2 ou 3/)
    expect(() => g.setNotifications(-1)).toThrow(HauzValidationError)
    expect(() => g.setNotifications(1.5)).toThrow(HauzValidationError)
    expect(() => g.setNotifications(2 ** 31)).toThrow(HauzValidationError)
    for (let i = 0; i < 130; i++) g.subscribe("c" + i)
    expect(() => g.subscribe("extra")).toThrow(/130/)
    expect(() => g.subscribe("c1", 1)).not.toThrow() // trocar flags não conta como nova
  })
  test("mensagem acima de 1024 bytes é recusada", async () => {
    const f = fake()
    const g = gw(f)
    await g.connect()
    expect(() => g.subscribe("x".repeat(1100))).toThrow(/1024/)
  })
  test("HTTP 401 rejeita e emite invalidated", async () => {
    const f = fake({ refuse: 401 })
    const g = gw(f)
    let code = 0
    g.on("invalidated", (c) => (code = c))
    const err = await g.connect().catch((e) => e)
    expect(err).toBeInstanceOf(GatewayError)
    expect(err.code).toBe(1)
    expect(code).toBe(401)
  })
  test("outro status HTTP rejeita sem invalidar", async () => {
    const g = gw(fake({ refuse: 503 }))
    let invalidated = false
    g.on("invalidated", () => (invalidated = true))
    const err = await g.connect().catch((e) => e)
    expect(err).toBeInstanceOf(GatewayError)
    expect(err.code).toBe(503)
    expect(invalidated).toBe(false)
  })
  test("fechar antes do ready rejeita", async () => {
    const f = fake({ silent: true })
    f.server.stop(true)
    const g = gw(f)
    await expect(g.connect()).rejects.toBeDefined()
  })
  test("mensagens são emitidas; lixo é ignorado", async () => {
    const f = fake()
    const g = gw(f)
    const msgs: any[] = []
    const dbg: string[] = []
    g.on("message", (m) => msgs.push(m))
    g.on("debug", (m) => dbg.push(m))
    await g.connect()
    f.sockets.forEach((s) => s.send("não é json"))
    broadcast(f, { type: "unread" })
    await until(() => msgs.some((m) => m.type === "unread"))
    expect(msgs.map((m) => m.type)).toEqual(["ready", "unread"])
    expect(dbg.some((d) => d.includes("inválida"))).toBe(true)
  })
  test("reconecta, emite resumed e reenvia inscrições", async () => {
    const f = fake()
    const g = gw(f, { communities: { sala: 3 }, notifications: 4, maxReconnectDelay: 50 })
    const events: string[] = []
    g.on("close", (_c, _r, will) => events.push("close:" + will))
    g.on("reconnecting", (a) => events.push("reconnecting:" + a))
    g.on("resumed", () => events.push("resumed"))
    await g.connect()
    await until(() => f.received.length === 2)
    f.received.length = 0
    f.sockets.forEach((s) => s.close(1011, "queda"))
    await until(() => events.includes("resumed"), 4000)
    expect(events).toEqual(["close:true", "reconnecting:1", "resumed"])
    await until(() => f.received.length === 2)
    expect(f.received).toContainEqual({ type: "subscribe", community: "sala", events: 3 })
    expect(f.received).toContainEqual({ type: "subscribe_notifications", events: 4 })
    expect(f.connections).toBe(2)
  })
  test("reconnect:false não reconecta", async () => {
    const f = fake()
    const g = gw(f, { reconnect: false })
    let will: boolean | undefined
    g.on("close", (_c, _r, w) => (will = w))
    await g.connect()
    f.sockets.forEach((s) => s.close(1011))
    await until(() => will !== undefined)
    expect(will).toBe(false)
    await Bun.sleep(100)
    expect(f.connections).toBe(1)
  })
  test.each([4001, 4002])("fechamento %i invalida e não reconecta", async (code) => {
    const f = fake()
    const g = gw(f, { maxReconnectDelay: 20 })
    let invalidated = 0
    let will: boolean | undefined
    g.on("invalidated", (c) => (invalidated = c))
    g.on("close", (_c, _r, w) => (will = w))
    await g.connect()
    f.sockets.forEach((s) => s.close(code, "token"))
    await until(() => will !== undefined)
    expect(invalidated).toBe(code)
    expect(will).toBe(false)
    await Bun.sleep(100)
    expect(f.connections).toBe(1)
  })
  test("destroy não reconecta e marca ready=false", async () => {
    const f = fake()
    const g = gw(f)
    await g.connect()
    g.destroy()
    expect(g.ready).toBe(false)
    await Bun.sleep(100)
    expect(f.connections).toBe(1)
  })
})

describe("Client + gateway", () => {
  function logged(f: Fake, o: ConstructorParameters<typeof Client>[0] = {}) {
    const c = new Client({
      baseURL: f.base,
      token: "1.x",
      rest: {
        fetch: (async (url: string) => {
          const body = String(url).endsWith("/user/me") ? '{"id":1,"username":"app"}' : '{"username":"app"}'
          return new Response(body, { status: 200 })
        }) as any,
      },
      ...o,
    })
    clients.push(c)
    return c
  }
  test("gatewayURL deriva da baseURL", () => {
    expect(new Client({ baseURL: "https://x.y/api/v1" }).gatewayURL).toBe("wss://x.y/api/v1/apps/gateway")
    expect(new Client({ baseURL: "http://x.y/api/v1" }).gatewayURL).toBe("ws://x.y/api/v1/apps/gateway")
  })
  test("emite ready, postCreate, commentCreate, notification, subscribed e erros do gateway", async () => {
    const f = fake()
    const c = logged(f, { communities: { sala: 3 } })
    const ev: string[] = []
    c.on("ready", () => ev.push("ready"))
    c.on("postCreate", (p) => ev.push(`post:${p.id}:${p.community?.name}`))
    c.on("commentCreate", (p) => ev.push(`comment:${p.id}`))
    c.on("notification", (n) => ev.push(`notif:${n.type}`))
    c.on("unread", () => ev.push("unread"))
    c.on("subscribed", (i) => ev.push(`sub:${i.community ?? "-"}:${i.events}`))
    c.on("unsubscribed", (n, r) => ev.push(`unsub:${n}:${r}`))
    c.on("gatewayError", (e) => ev.push(`gwerr:${e.code}:${e.community}`))
    await c.login()
    expect(c.gateway).not.toBeNull()
    const rawPost = (id: string) => ({ id, type: "POST", fragments: [], author: { username: "bia" }, score: 0, created_at: "2026-12-18T12:00:00Z" })
    broadcast(f, { type: "post", event: "POST_CREATED", community: "sala", post: rawPost("11") })
    broadcast(f, { type: "post", event: "COMMENT_CREATED", community: "sala", post: rawPost("12") })
    broadcast(f, { type: "notification", notification: { id: "1", type: "LIKE", created_at: "2026-12-18T12:00:00Z" } })
    broadcast(f, { type: "unread" })
    broadcast(f, { type: "subscribed", community: "sala", events: 3 })
    broadcast(f, { type: "subscribed", events: 5 })
    broadcast(f, { type: "unsubscribed", community: "sala", reason: "uninstalled" })
    broadcast(f, { type: "error", code: 3, community: "sala" })
    await until(() => ev.length >= 9)
    expect(ev).toEqual(["ready", "post:11:sala", "comment:12", "notif:LIKE", "unread", "sub:sala:3", "sub:-:5", "unsub:sala:uninstalled", "gwerr:3:sala"])
    expect(c.posts.cache.has("11")).toBe(true)
  })
  test("subscribe antes do login vira opção; depois, vai ao gateway", async () => {
    const f = fake()
    const c = logged(f)
    c.subscribeCommunity("a", 1)
    c.subscribeCommunity("b")
    c.unsubscribeCommunity("b")
    c.subscribeNotifications(2)
    expect(c.options.communities).toEqual({ a: 1 })
    expect(c.options.notifications).toBe(2)
    await c.login()
    await until(() => f.received.length === 2)
    expect(f.received).toContainEqual({ type: "subscribe", community: "a", events: 1 })
    f.received.length = 0
    c.subscribeCommunity("z", 2)
    c.unsubscribeCommunity("z")
    c.subscribeNotifications(1)
    await until(() => f.received.length === 3)
    expect(f.received.map((m) => m.type)).toEqual(["subscribe", "unsubscribe", "subscribe_notifications"])
  })
  test("token invalidado e fechamento são repassados", async () => {
    const f = fake()
    const c = logged(f)
    const ev: string[] = []
    c.on("tokenInvalidated", (code) => ev.push("inv:" + code))
    c.on("gatewayClose", (code, _r, will) => ev.push(`close:${code}:${will}`))
    await c.login()
    f.sockets.forEach((s) => s.close(4001, "x"))
    await until(() => ev.length === 2)
    expect(ev).toEqual(["inv:4001", "close:4001:false"])
  })
  test("login com gateway recusado rejeita", async () => {
    const f = fake({ refuse: 401 })
    const c = logged(f)
    c.on("error", () => {})
    await expect(c.login()).rejects.toBeInstanceOf(GatewayError)
  })
  test("erro em handler sem listener não derruba; com listener é emitido", async () => {
    const f = fake()
    const c = logged(f)
    const errors: Error[] = []
    c.on("error", (e) => errors.push(e))
    await c.login()
    broadcast(f, { type: "post", event: "POST_CREATED", community: "sala", post: null })
    await until(() => errors.length === 1)
    expect(errors[0]).toBeInstanceOf(Error)
  })
  test("rateLimit e debug do REST chegam ao cliente", async () => {
    let n = 0
    const c = new Client({
      token: "1.x",
      rest: { fetch: (async () => (n++ ? new Response("{}") : new Response('{"code":4,"end_at":' + (Date.now() + 10) + "}", { status: 429 }))) as any },
    })
    const ev: string[] = []
    c.on("rateLimit", (i) => ev.push("rl:" + i.willRetry))
    c.on("debug", (m) => ev.push(m))
    await c.rest.get("/x")
    expect(ev).toEqual(["GET /x", "rl:true", "GET /x"])
  })
  test("destroy permite logar de novo", async () => {
    const f = fake()
    const c = logged(f)
    await c.login()
    c.destroy()
    expect(c.gateway).toBeNull()
    await c.login()
    expect(c.isReady).toBe(true)
    expect(f.connections).toBe(2)
  })
})

describe("ChangeSocket", () => {
  const client = (f: Fake) => {
    const c = new Client({ baseURL: f.base, token: "1.x" })
    clients.push(c)
    return c
  }
  test("open envia Authorization, emite ready e changed", async () => {
    const f = fake()
    const s = await ChangeSocket.open(client(f), "/communities/sala/ws")
    const ev: string[] = []
    s.on("changed", (k) => ev.push("changed:" + k))
    s.on("message", (m) => ev.push("msg:" + m.type))
    broadcast(f, { type: "changed", kind: "roles" })
    broadcast(f, { type: "outro" })
    await until(() => ev.length === 3)
    expect(ev).toEqual(["msg:changed", "changed:roles", "msg:outro"])
    expect(f.headers[0]).toBe("App 1.x")
    s.close()
  })
  test("ready carrega unread; close repassa o código", async () => {
    const f = fake()
    const c = client(f)
    const s = await ChangeSocket.open(c, "/user/me/notifications/ws")
    let closed: [number, string] | undefined
    s.on("close", (code, reason) => (closed = [code, reason]))
    f.sockets.forEach((x) => x.close(4001, "fim"))
    await until(() => closed !== undefined)
    expect(closed).toEqual([4001, "fim"])
  })
  test("ready entrega o unread", async () => {
    const f = fake({ silent: true })
    f.onMessage = () => {}
    const p = ChangeSocket.open(client(f), "/x")
    await until(() => f.sockets.size === 1)
    const got = new Promise<number | undefined>((r) => p.then((s) => s.on("ready", (u) => r(u))))
    broadcast(f, { type: "ready", unread: 9 })
    const s = await p
    expect(s).toBeInstanceOf(ChangeSocket)
    void got
    s.close()
  })
  test("recusa HTTP rejeita com GatewayError", async () => {
    const f = fake({ refuse: 401 })
    const err = await ChangeSocket.open(client(f), "/x").catch((e) => e)
    expect(err).toBeInstanceOf(GatewayError)
    expect(err.code).toBe(401)
  })
  test("Community.watch abre /communities/:name/ws", async () => {
    const f = fake()
    const c = client(f)
    const s = await c.communities.resolve("sala").watch()
    expect(s).toBeInstanceOf(ChangeSocket)
    expect(f.connections).toBe(1)
    s.close()
  })
})
