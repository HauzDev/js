import { describe, expect, test } from "bun:test"
import { Channel, Member, Notification, Post, Profile, Role } from "../src"
import { mockClient, RAW_POST } from "./helpers"

describe("Profile", () => {
  test("campos, bot e toString", () => {
    const { client } = mockClient()
    const p = new Profile(client, { username: "bia", is_private: true, created_at: "2026-01-01T00:00:00Z", followers_count: 4 })
    expect(p.isPrivate).toBe(true)
    expect(p.followersCount).toBe(4)
    expect(p.createdAt).toBeInstanceOf(Date)
    expect(p.bot).toBe(false)
    expect(String(p)).toBe("@bia")
    expect(new Profile(client, { username: "x", is_app: true }).bot).toBe(true)
    expect(new Profile(client, { username: "x", app_id: "5" }).bot).toBe(true)
  })
  test("atalhos delegam aos gerenciadores", async () => {
    const { client, calls } = mockClient(() => ({ username: "bia" }))
    const p = new Profile(client, { username: "bia" })
    await p.fetch()
    await p.block()
    await p.unblock()
    await p.report("SPAM")
    await p.sendAcknowledgment("oi").catch(() => {})
    expect(calls.map((c) => `${c.method} ${c.path}`).slice(0, 4)).toEqual(["GET /profiles/bia", "POST /profiles/bia/block", "DELETE /profiles/bia/block", "POST /profiles/bia/report"])
  })
  test("listas", async () => {
    const { client, calls } = mockClient(() => [])
    const p = new Profile(client, { username: "bia" })
    await p.fetchPosts({ sort: "top" })
    await p.fetchFollowers()
    await p.fetchFollows()
    await p.fetchAffiliates()
    await p.fetchRelationship().catch(() => {})
    expect(calls.map((c) => c.path)).toEqual(["/profiles/bia/posts?sort=top", "/profiles/bia/followers", "/profiles/bia/follows", "/profiles/bia/affiliates", "/profiles/bia/following"])
  })
})

describe("Post", () => {
  test("getters", () => {
    const { client } = mockClient()
    const p = new Post(client, RAW_POST("5", { fragments: [{ id: 1, type: "TEXT", content: "a" }, { id: 2, type: "TEXT", content: "b" }, { id: 3, type: "POLL", title: "t", ends_at: "2099-01-01T00:00:00Z", options: [] }, { id: 4, type: "EVENT", title: "e", starts_at: "2099-01-01T00:00:00Z", attendees: 0 }], parent_id: "4" }))
    expect(p.content).toBe("a\nb")
    expect(String(p)).toBe("a\nb")
    expect(p.polls).toHaveLength(1)
    expect(p.polls[0]!.endsAt).toBeInstanceOf(Date)
    expect(p.eventFragment!.id).toBe(4 as any)
    expect(p.isComment).toBe(true)
    expect(p.url).toBe("https://hauz.dev/posts/5")
    expect(p.createdAt).toBeInstanceOf(Date)
    expect(p.author).toBeInstanceOf(Profile)
    expect(p.community).toBeUndefined()
  })
  test("isComment: repost/quote com pai não é comentário; isOwn compara com o app", () => {
    const { client } = mockClient()
    expect(new Post(client, RAW_POST("1", { type: "QUOTE", parent_id: "2" })).isComment).toBe(false)
    expect(new Post(client, RAW_POST("1")).isComment).toBe(false)
    expect(new Post(client, RAW_POST("1")).isOwn).toBe(false)
    ;(client as any).user = { username: "meu_app" }
    expect(new Post(client, RAW_POST("1")).isOwn).toBe(true)
  })
  test("comunidade e canal", () => {
    const { client } = mockClient()
    const p = new Post(client, RAW_POST("1", { community: { name: "sala" }, community_channel: { id: "9", type: 1, name: "geral" } }))
    expect(p.community!.name).toBe("sala")
    expect(p.communityChannel).toBeInstanceOf(Channel)
    expect(p.communityChannel!.community.name).toBe("sala")
    expect(new Post(client, RAW_POST("1"), "outra").community!.name).toBe("outra")
  })
  test("reply em comunidade usa o canal do pai", async () => {
    const { client, last } = mockClient(() => ({ post: RAW_POST("2") }))
    const p = new Post(client, RAW_POST("1", { community: { name: "sala" }, community_channel: { id: "9", type: 1, name: "g" } }))
    await p.reply("resposta")
    expect(last().json).toMatchObject({ community: "sala", channel_id: 9, parent_id: 1 })
    const solo = new Post(client, RAW_POST("7"))
    await solo.reply({ content: "x" })
    expect(last().json.community).toBeUndefined()
    expect(last().json.parent_id).toBe(7)
  })
  test("atalhos", async () => {
    const { client, calls } = mockClient((c) => (c.path.endsWith("/like") ? { liked: true, changed: true, deleted: true } : c.method === "GET" && !c.path.includes("comments") && !c.path.includes("votes") ? RAW_POST("1") : { post: RAW_POST("1") }))
    const p = new Post(client, RAW_POST("1"))
    await p.fetch()
    await p.edit({ content: "n" })
    await p.like()
    await p.changeVote("DOWNVOTE")
    await p.removeVote()
    await p.repost()
    await p.quote({ content: "q" })
    await p.markSeen()
    await p.report("SPAM")
    await p.votePoll(2, 3)
    await p.delete()
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      "GET /posts/1", "PATCH /posts/1", "POST /posts/1/like", "PATCH /posts/1/like", "DELETE /posts/1/like", "POST /posts/1/repost",
      "POST /posts/1/quote", "POST /posts/1/seen", "POST /posts/1/report", "POST /posts/1/polls/2/vote", "DELETE /posts/1",
    ])
  })
  test("hide/restore exigem comunidade", async () => {
    const { client, last } = mockClient()
    const p = new Post(client, RAW_POST("1"))
    expect(() => p.hide()).toThrow(TypeError)
    const c = new Post(client, RAW_POST("1"), "sala")
    await c.hide()
    expect(last().path).toBe("/communities/sala/mod/post/1")
    await c.restore()
    expect(last().path).toBe("/communities/sala/mod/post/1/restore")
  })
})

describe("Channel", () => {
  test("tipos e send", async () => {
    const { client, last } = mockClient(() => ({ post: RAW_POST("1") }))
    const c = new Channel(client, { id: "9", type: 3, name: "link", url: "https://x" }, "sala")
    expect(c.isLink).toBe(true)
    expect(c.isForum).toBe(false)
    expect(c.permissionsField.bitfield).toBe(0)
    expect(String(c)).toBe("link")
    await c.send("oi")
    expect(last().json).toMatchObject({ community: "sala", channel_id: 9 })
    await c.send({ content: "x" })
    expect(last().json.channel_id).toBe(9)
  })
  test("sem comunidade lança", () => {
    const { client } = mockClient()
    expect(() => new Channel(client, { id: "1", type: 1, name: "n" }).community).toThrow(TypeError)
  })
  test("edit mescla a resposta; delete/move/feed/seen/permissões", async () => {
    const { client, calls } = mockClient((c) => (c.method === "PATCH" && c.path.endsWith("/channels/9") ? { id: "9", type: 1, name: "novo" } : c.path.endsWith("/permissions") ? { role_permissions: [], member_permissions: [] } : []))
    const c = new Channel(client, { id: "9", type: 1, name: "velho" }, "sala")
    await c.edit({ name: "novo" })
    expect(c.name).toBe("novo")
    await c.move({ root: true })
    await c.fetchPermissionOverrides()
    await c.fetchFeed()
    await c.markSeen()
    await c.delete()
    expect(calls.map((x) => `${x.method} ${x.path}`)).toEqual([
      "PATCH /communities/sala/channels/9", "PATCH /communities/sala/channels", "GET /communities/sala/channels/9/permissions",
      "GET /communities/sala/channels/9/feed", "POST /communities/sala/channels/9/seen", "DELETE /communities/sala/channels/9",
    ])
  })
})

describe("Role", () => {
  test("protegido/reservado/cor/permissões", () => {
    const { client } = mockClient()
    const normal = new Role(client, { id: "1", name: "Mod", position: 10, permissions: 6, color: 255 }, "sala")
    expect(normal.protected).toBe(false)
    expect(normal.reserved).toBe(false)
    expect(normal.hexColor).toBe("#0000ff")
    expect(normal.permissionsField.has("Post")).toBe(true)
    expect(String(normal)).toBe("@Mod")
    expect(new Role(client, { id: "2", name: "a", position: 253, appId: "5" }, "sala").protected).toBe(true)
    for (const position of [0, 254, 255]) expect(new Role(client, { id: "3", name: "r", position }, "sala").reserved).toBe(true)
    expect(new Role(client, { id: "3", name: "r", position: 1 }, "s").hexColor).toBe("#000000")
  })
  test("edit e delete", async () => {
    const { client, calls } = mockClient(() => ({ id: "1", name: "Novo", position: 10 }))
    const r = new Role(client, { id: "1", name: "Mod", position: 10 }, "sala")
    await r.edit({ name: "Novo" })
    expect(r.name).toBe("Novo")
    await r.delete()
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(["PATCH /communities/sala/roles/1", "DELETE /communities/sala/roles/1"])
  })
})

describe("Member", () => {
  test("atalhos de cargo e moderação", async () => {
    const { client, calls } = mockClient()
    const m = new Member(client, { profile: { username: "bia" }, joined_at: "2026-01-01T00:00:00Z" }, "sala")
    expect(m.username).toBe("bia")
    await m.addRole(5)
    await m.removeRole(5)
    await m.ban("r")
    await m.kick()
    await m.mute(10)
    await m.unmute()
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      "POST /communities/sala/members/bia/roles", "DELETE /communities/sala/members/bia/roles",
      "POST /communities/sala/mod/user/bia/ban", "POST /communities/sala/mod/user/bia/kick",
      "POST /communities/sala/mod/user/bia/mute", "POST /communities/sala/mod/user/bia/unmute",
    ])
  })
  test("muted expirado", () => {
    const { client } = mockClient()
    const m = new Member(client, { profile: { username: "a" }, muted_until: "2000-01-01T00:00:00Z" }, "s")
    expect(m.muted).toBe(false)
  })
})

describe("Notification", () => {
  const raw = { id: "300", type: "MENTION", post_id: "7", actor: { username: "bia" }, created_at: "2026-01-01T00:00:00Z" }
  test("campos e read", () => {
    const { client } = mockClient()
    const n = new Notification(client, raw)
    expect(n.read).toBe(false)
    expect(n.readAt).toBeNull()
    expect(n.actor).toBeInstanceOf(Profile)
    expect(new Notification(client, { ...raw, read_at: "2026-01-02T00:00:00Z" }).read).toBe(true)
    expect(new Notification(client, { id: "1", type: "FOLLOW" }).actor).toBeUndefined()
  })
  test("markRead e fetchPost", async () => {
    const { client, calls } = mockClient((c) => (c.path.startsWith("/posts/") ? RAW_POST("7") : {}))
    ;(client as any).user = { markNotificationsRead: async (ids: string[]) => void (await client.rest.post("/user/me/notifications/read", { ids })) }
    const n = new Notification(client, raw)
    await n.markRead()
    expect(n.read).toBe(true)
    expect((await n.fetchPost()).id).toBe("7")
    expect(calls.at(-1)!.path).toBe("/posts/7")
    await expect(new Notification(client, { id: "1", type: "FOLLOW" }).fetchPost()).rejects.toBeInstanceOf(TypeError)
  })
})
