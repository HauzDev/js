import { describe, expect, test } from "bun:test"
import { EventBuilder, HauzValidationError, Notification } from "../src"
import { mockClient, RAW_POST, reply } from "./helpers"

describe("FeedManager", () => {
  test("fetch com aba e paginação", async () => {
    const { client, last } = mockClient(() => [RAW_POST("1")])
    expect((await client.feed.fetch({ tab: "friends", page: 1, limit: 5 }))[0]!.id).toBe("1")
    expect(last().path).toBe("/feed?page=1&limit=5&tab=friends")
    await client.feed.fetch({ tab: "" })
    expect(last().path).toBe("/feed")
    await client.feed.fetch()
    expect(last().path).toBe("/feed")
    await expect(client.feed.fetch({ tab: "x" as any })).rejects.toThrow(/tab/)
  })
})

describe("SearchManager", () => {
  test("posts/comments com filtros", async () => {
    const { client, last } = mockClient(() => [RAW_POST("1")])
    await client.search.posts("oi", { limit: 3, community: "sala", channelId: 9 })
    expect(last().path).toBe("/search/posts?q=oi&limit=3&community=sala&channel=9")
    await client.search.comments("oi")
    expect(last().path).toBe("/search/comments?q=oi")
  })
  test("profiles não leva community/channel", async () => {
    const { client, last } = mockClient(() => [{ profile_id: "1", username: "a" }])
    const r = await client.search.profiles("a", { limit: 2 })
    expect(last().path).toBe("/search/profiles?q=a&limit=2")
    expect(r[0]!.profileId).toBe("1")
  })
  test("validações", async () => {
    const { client, calls } = mockClient(() => [])
    await expect(client.search.posts("")).rejects.toThrow(/busca/)
    await expect(client.search.posts("a", { limit: 0 })).rejects.toThrow(/limit/)
    await expect(client.search.posts("a", { limit: 1.5 })).rejects.toThrow(HauzValidationError)
    await expect(client.search.posts("a", { channelId: "x" })).rejects.toBeInstanceOf(TypeError)
    expect(calls).toHaveLength(0)
  })
})

describe("EventManager", () => {
  const ev = { id: "1", type: "EVENT", title: "t", starts_at: "2099-01-01T00:00:00Z", attendees: 2 }
  test("attend/unattend", async () => {
    const { client, last } = mockClient(() => ({ event_id: "1", attending: true, attendees: 3 }))
    const r = await client.events.attend(1)
    expect(last().method).toBe("POST")
    expect(last().path).toBe("/events/1/attendees")
    expect(r).toEqual({ eventId: "1", attending: true, attendees: 3 })
    await client.events.unattend(1)
    expect(last().method).toBe("DELETE")
  })
  test("edit usa corpo parcial e start", async () => {
    const { client, last } = mockClient(() => ({ event: ev }))
    const e = await client.events.edit(1, { title: "novo" })
    expect(last().method).toBe("PATCH")
    expect(last().json).toEqual({ title: "novo" })
    expect(e.startsAt).toBeInstanceOf(Date)
    await client.events.edit(1, new EventBuilder().setLocation("aqui"))
    expect(last().json).toEqual({ location: "aqui" })
    await expect(client.events.edit(1, {})).rejects.toBeInstanceOf(HauzValidationError)
    await expect(client.events.edit(1, { startsAt: new Date(0) })).rejects.toThrow(/futuro/)
    const s = await client.events.start(1)
    expect(last().path).toBe("/events/1/start")
    expect(s.attendees).toBe(2)
  })
})

describe("MediaManager", () => {
  test("uploadImage/uploadFile/uploadVideo", async () => {
    const { client, calls } = mockClient(() => ({ id: "x" }))
    await client.media.uploadImage(new Uint8Array([1, 2, 3]), "image/png")
    expect(calls[0]!.path).toBe("/media")
    expect(calls[0]!.headers.get("content-type")).toBe("image/png")
    expect(calls[0]!.blob!.size).toBe(3)
    await client.media.uploadFile(new Blob(["code"]), "main.go")
    expect(calls[1]!.path).toBe("/media/file?name=main.go")
    await client.media.uploadVideo(new Blob(["v"], { type: "video/mp4" }))
    expect(calls[2]!.path).toBe("/media/video")
    expect(calls[2]!.headers.get("content-type")).toBe("video/mp4")
    await expect(client.media.uploadFile(new Blob(["x"]), "")).rejects.toThrow(/name/)
    await expect(client.media.uploadImage(5 as any)).rejects.toBeInstanceOf(HauzValidationError)
  })
})

describe("ClientUser", () => {
  async function logged(responder: Parameters<typeof mockClient>[0] = () => ({})) {
    const m = mockClient((c) => {
      if (c.path === "/user/me") return '{"id":291034857736212480,"username":"meu_app"}'
      if (c.path === "/user/profile" && c.method === "GET") return '{"username":"meu_app","app_id":291034857736212480,"reputation":5}'
      return responder(c)
    }, { gateway: false })
    await m.client.login()
    return m
  }
  test("login carrega o usuário sem gateway", async () => {
    const { client, calls } = await logged()
    expect(client.isReady).toBe(true)
    expect(client.user.id).toBe("291034857736212480")
    expect(client.user.appId).toBe("291034857736212480")
    expect(client.user.bot).toBe(true)
    expect(client.user.reputation).toBe(5)
    expect(calls[0]!.headers.get("authorization")).toBe("App 1.segredo")
    expect(client.gateway).toBeNull()
    client.destroy()
    expect(client.isReady).toBe(false)
  })
  test("login sem token falha", async () => {
    const prev = process.env.HAUZ_TOKEN
    delete process.env.HAUZ_TOKEN
    try {
      const { client } = mockClient(undefined, { token: "" })
      await expect(client.login()).rejects.toThrow(/Token ausente/)
    } finally {
      if (prev !== undefined) process.env.HAUZ_TOKEN = prev
    }
  })
  test("edit valida e envia", async () => {
    const { client, last } = await logged(() => ({ name: "Novo" }))
    await client.user.edit({ name: "Novo", bio: "b" })
    expect(last().method).toBe("PATCH")
    expect(last().json).toEqual({ name: "Novo", bio: "b" })
    expect(client.user.name).toBe("Novo")
    await expect(client.user.edit({})).rejects.toBeInstanceOf(HauzValidationError)
    await expect(client.user.edit({ username: "ab" })).rejects.toThrow(/username/)
    await expect(client.user.edit({ username: "a b c" })).rejects.toThrow(/username/)
    await expect(client.user.edit({ username: "x".repeat(22) })).rejects.toThrow(/username/)
    await expect(client.user.edit({ name: "x".repeat(51) })).rejects.toThrow(/name/)
    await expect(client.user.edit({ bio: "x".repeat(161) })).rejects.toThrow(/bio/)
    await expect(client.user.edit({ pronouns: "x".repeat(31) })).rejects.toThrow(/pronouns/)
    await expect(client.user.edit({ name: null })).resolves.toBeDefined()
  })
  test("avatar, banner, fetchMe, fetchProfile", async () => {
    const { client, calls } = await logged((c) => (c.path.endsWith("avatar") ? { avatar: "a" } : c.path.endsWith("banner") ? { banner: "b" } : {}))
    expect(await client.user.setAvatar(new Uint8Array([1]), "image/png")).toBe("a")
    expect(await client.user.setBanner(new Uint8Array([1]), "image/png")).toBe("b")
    expect(calls.at(-1)!.method).toBe("PUT")
    expect(calls.at(-1)!.path).toBe("/user/profile/banner")
    expect((await client.user.fetchMe()).username).toBe("meu_app")
    expect(await client.user.fetchProfile()).toBe(client.user)
  })
  test("configurações de reconhecimento e privacidade", async () => {
    const { client, last } = await logged((c) => ({ acknowledgments_from: "FRIENDS", acknowledgment_comments_from: "NOBODY", is_private: true, comments_from: "ALL", hide_follow_relations: false }))
    const a = await client.user.setAcknowledgmentSettings({ acknowledgmentsFrom: "FRIENDS" })
    expect(last().path).toBe("/user/profile/settings")
    expect(last().json).toEqual({ acknowledgments_from: "FRIENDS" })
    expect(a.acknowledgmentCommentsFrom).toBe("NOBODY")
    const p = await client.user.setProfilePrivacy({ isPrivate: true, hideFollowRelations: false })
    expect(last().json).toEqual({ is_private: true, hide_follow_relations: false })
    expect(p.isPrivate).toBe(true)
    await expect(client.user.setAcknowledgmentSettings({})).rejects.toBeInstanceOf(HauzValidationError)
    await expect(client.user.setProfilePrivacy({})).rejects.toBeInstanceOf(HauzValidationError)
  })
  test("reconhecimentos do app, bloqueios, histórico, xp", async () => {
    const { client, last } = await logged((c) => {
      if (c.path.startsWith("/user/profile/acknowledgments") && c.method === "GET") return [{ id: "1", message: "m", is_approved: false }]
      if (c.path.includes("/approve") || c.path.includes("/unapprove")) return { id: "1", is_approved: c.path.includes("/unapprove") ? false : true }
      if (c.path.startsWith("/user/profile/history") && c.method === "GET") return [{ seen_at: "2026-01-01T00:00:00Z", post: RAW_POST("4") }]
      if (c.path === "/user/profile/xp") return { xp: 10, level: 2 }
      return []
    })
    const acks = await client.user.fetchAcknowledgments({ status: "pending" })
    expect(last().path).toBe("/user/profile/acknowledgments?status=pending")
    expect(acks[0]!.isApproved).toBe(false)
    expect(await client.user.approveAcknowledgment(1)).toEqual({ id: "1", isApproved: true })
    expect(last().method).toBe("PATCH")
    expect(await client.user.unapproveAcknowledgment(1)).toEqual({ id: "1", isApproved: false })
    await client.user.deleteAcknowledgment(1)
    expect(last().method).toBe("DELETE")
    await client.user.fetchBlocks({ page: 1 })
    expect(last().path).toBe("/user/profile/blocks?page=1")
    const h = await client.user.fetchHistory()
    expect(h[0]!.seenAt).toBeInstanceOf(Date)
    expect(h[0]!.post.id).toBe("4")
    await client.user.removeFromHistory(4)
    expect(last().path).toBe("/user/profile/history/4")
    await client.user.clearHistory()
    expect(last().path).toBe("/user/profile/history")
    expect(await client.user.fetchXp()).toEqual({ xp: 10, level: 2 })
  })
  test("notificações", async () => {
    const { client, last } = await logged((c) => {
      if (c.path.startsWith("/user/me/notifications") && c.method === "GET") return { notifications: [{ id: 1, type: "MENTION", actor: { username: "bia" }, post_id: 7, created_at: "2026-01-01T00:00:00Z" }], unread: 1 }
      if (c.path === "/user/me/notifications" && c.method === "PATCH") return { mentions: true, poll_votes: false }
      return {}
    })
    const r = await client.user.fetchNotifications({ unread: true, limit: 5 })
    expect(last().path).toBe("/user/me/notifications?limit=5&unread=true")
    expect(r.unread).toBe(1)
    expect(r.notifications[0]).toBeInstanceOf(Notification)
    await client.user.markNotificationsRead()
    expect(last().path).toBe("/user/me/notifications/read")
    expect(last().body).toBe("")
    await client.user.markNotificationsRead(["291034857736212480", 2])
    expect(last().body).toBe('{"ids":[291034857736212480,2]}')
    await client.user.deleteReadNotifications()
    expect(last().method).toBe("DELETE")
    const s = await client.user.setNotificationSettings({ mentions: true, pollVotes: false, likes: undefined })
    expect(last().json).toEqual({ mentions: true, poll_votes: false })
    expect(s.pollVotes).toBe(false)
    await client.user.fetchNotificationSettings()
    expect(last().method).toBe("PATCH")
    await expect(client.user.setNotificationSettings({})).rejects.toBeInstanceOf(HauzValidationError)
  })
  test("status, mutes, interesses, privacidade, idioma, flags", async () => {
    const { client, last } = await logged((c) => {
      if (c.path === "/user/me/status" && c.method === "GET") return { status: "dnd" }
      if (c.path === "/user/me/language") return { language: "en" }
      if (c.path === "/user/me/privacy") return { telemetry_post_opens: true }
      if (c.path === "/user/me/interests") return { retention_days: 30, authors: [], communities: [], post_types: [] }
      if (c.path === "/user/me/flags") return { beta: true }
      return []
    })
    expect(await client.user.fetchStatus()).toBe("dnd")
    await client.user.setStatus("afk")
    expect(last().method).toBe("PUT")
    expect(last().json).toEqual({ status: "afk" })
    await expect(client.user.setStatus("x" as any)).rejects.toBeInstanceOf(HauzValidationError)
    await client.user.fetchFeedMutes()
    await client.user.addFeedMute("CHANNEL", 5)
    expect(last().json).toEqual({ kind: "CHANNEL", target: "5" })
    await expect(client.user.addFeedMute("X" as any, 1)).rejects.toThrow(/kind/)
    await client.user.removeFeedMute("PROFILE", "a b")
    expect(last().path).toBe("/user/me/feed-mutes/PROFILE/a%20b")
    expect((await client.user.fetchInterests()).retentionDays).toBe(30)
    await client.user.clearInterests()
    expect(last().method).toBe("DELETE")
    expect(await client.user.accountPrivacy({ telemetryPostOpens: true })).toEqual({ telemetryPostOpens: true })
    expect(last().json).toEqual({ telemetry_post_opens: true })
    await client.user.accountPrivacy()
    expect(last().body).toBe("")
    expect(await client.user.language("en")).toBe("en")
    expect(last().json).toEqual({ language: "en" })
    await client.user.language()
    expect(last().body).toBe("")
    await expect(client.user.language("xx" as any)).rejects.toBeInstanceOf(HauzValidationError)
    expect(await client.user.fetchFlags()).toEqual({ beta: true })
  })
})

test("reply() helper devolve status", () => {
  expect(reply({}, 201).status).toBe(201)
})
