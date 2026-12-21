import { describe, expect, test } from "bun:test";
import {
	App,
	Channel,
	Collection,
	Community,
	HauzValidationError,
	Member,
	Role,
	RulesBuilder,
} from "../src";
import { mockClient, RAW_POST, reply } from "./helpers";

describe("CommunityManager", () => {
	test("resolve não chama a API e reutiliza instâncias", () => {
		const { client, calls } = mockClient();
		const a = client.communities.resolve("sala");
		expect(a).toBeInstanceOf(Community);
		expect(client.communities.resolve("sala")).toBe(a);
		expect(client.communities.resolve(a)).toBe(a);
		expect(calls).toHaveLength(0);
		expect(a.url).toBe("https://hauz.dev/c/sala");
		expect(String(a)).toBe("sala");
	});
	test("list/fetch preenchem o cache", async () => {
		const { client, last } = mockClient((c) =>
			c.path === "/communities"
				? [{ name: "a" }, { name: "b", description: "d" }]
				: {
						name: "a",
						visibility: "PUBLIC",
						me: { roles: ["1"], joined_at: "2026-01-01T00:00:00Z" },
					},
		);
		const list = await client.communities.list();
		expect(list).toBeInstanceOf(Collection);
		expect([...list.keys()]).toEqual(["a", "b"]);
		expect(list.get("b")!.description).toBe("d");
		const a = await client.communities.fetch("a");
		expect(a).toBe(list.get("a")!);
		expect(a.visibility).toBe("PUBLIC");
		expect(a.me!.joinedAt).toBeInstanceOf(Date);
		expect(last().path).toBe("/communities/a");
	});
	test("reorder exige exatamente um entre before/after", async () => {
		const { client, last } = mockClient();
		await client.communities.reorder({ community: "a", before: "b" });
		expect(last().method).toBe("PATCH");
		expect(last().json).toEqual({ community: "a", before: "b" });
		await expect(
			client.communities.reorder({ community: "a" }),
		).rejects.toBeInstanceOf(HauzValidationError);
		await expect(
			client.communities.reorder({ community: "a", before: "b", after: "c" }),
		).rejects.toBeInstanceOf(HauzValidationError);
	});
	test("search valida q e limit", async () => {
		const { client, last } = mockClient(() => [{ name: "x" }]);
		const r = await client.communities.search("abc", 5);
		expect(last().path).toBe("/communities/search?q=abc&limit=5");
		expect(r[0]!.name).toBe("x");
		await expect(client.communities.search("")).rejects.toThrow(/busca/);
		await expect(client.communities.search("x".repeat(101))).rejects.toThrow(
			HauzValidationError,
		);
		await expect(client.communities.search("a", 0)).rejects.toThrow(/limit/);
		await expect(client.communities.search("a", 51)).rejects.toThrow(/limit/);
	});
	test("edit renomeia no cache e valida", async () => {
		const { client, last } = mockClient(() => ({
			name: "nova",
			description: "d",
		}));
		const old = client.communities.resolve("velha");
		const c = await client.communities.edit("velha", {
			name: "nova",
			description: "d",
		});
		expect(last().method).toBe("PATCH");
		expect(last().path).toBe("/communities/velha");
		expect(client.communities.cache.has("velha")).toBe(false);
		expect(client.communities.cache.get("nova")).toBe(old);
		expect(c.name).toBe("nova");
		await expect(client.communities.edit("a", {})).rejects.toBeInstanceOf(
			HauzValidationError,
		);
		await expect(
			client.communities.edit("a", { description: "é".repeat(351) }),
		).rejects.toThrow(/700 bytes/);
		await expect(
			client.communities.edit("a", { description: "é".repeat(350) }),
		).resolves.toBeDefined();
	});
	test("Community.edit atualiza o nome da instância", async () => {
		const { client } = mockClient(() => ({ name: "nova" }));
		const c = client.communities.resolve("velha");
		await c.edit({ name: "nova" });
		expect(c.name).toBe("nova");
	});
	test("leave tira do cache; markSeen; fetchFeed", async () => {
		const { client, last } = mockClient((c) =>
			c.path.includes("/feed") ? [RAW_POST("1")] : {},
		);
		client.communities.resolve("sala");
		await client.communities.leave("sala");
		expect(last().path).toBe("/communities/sala/leave");
		expect(client.communities.cache.has("sala")).toBe(false);
		await client.communities.markSeen("sala");
		expect(last().path).toBe("/communities/sala/seen");
		const feed = await client.communities.fetchFeed("sala", { page: 1 });
		expect(last().path).toBe("/communities/sala/feed?page=1");
		expect(feed[0]!.community!.name).toBe("sala");
	});
	test("avatar e banner enviam o arquivo por PUT", async () => {
		const { client, calls } = mockClient((c) =>
			c.path.endsWith("avatar") ? { avatar: "k1" } : { banner: "k2" },
		);
		expect(
			await client.communities.setAvatar(
				"sala",
				new Uint8Array([1, 2]),
				"image/png",
			),
		).toBe("k1");
		expect(calls[0]!.method).toBe("PUT");
		expect(calls[0]!.path).toBe("/communities/sala/avatar");
		expect(calls[0]!.headers.get("content-type")).toBe("image/png");
		expect(calls[0]!.blob!.size).toBe(2);
		expect(
			await client.communities
				.resolve("sala")
				.setBanner(new Blob(["x"], { type: "image/gif" })),
		).toBe("k2");
		expect(calls[1]!.path).toBe("/communities/sala/banner");
		expect(
			await client.communities.resolve("sala").setAvatar(new Uint8Array([1])),
		).toBe("k1");
	});
	test("fetchSidebar", async () => {
		const { client, last } = mockClient(() => ({
			total: 3,
			online: 1,
			only_online: false,
			members: [
				{
					profile: { username: "bia" },
					joined_at: "2026-01-01T00:00:00Z",
					presence: "available",
				},
			],
			hoisted_roles: [{ id: "1", name: "Mod", position: 5, permissions: 2 }],
		}));
		const s = await client.communities
			.resolve("sala")
			.fetchSidebar({ channelId: 9 });
		expect(last().path).toBe("/communities/sala/sidebar?channel_id=9");
		expect(s.onlyOnline).toBe(false);
		expect(s.members[0]!.profile.username).toBe("bia");
		expect(s.members[0]!.joinedAt).toBeInstanceOf(Date);
		expect(s.hoistedRoles[0]).toBeInstanceOf(Role);
	});
	test("nomes são codificados na URL", async () => {
		const { client, last } = mockClient();
		await client.communities.markSeen("a b/c");
		expect(last().path).toBe("/communities/a%20b%2Fc/seen");
	});
});

describe("ChannelManager", () => {
	const raw = { id: "10", type: 1, name: "geral", permissions: 6 };
	test("list/fetch", async () => {
		const { client, last } = mockClient((c) =>
			c.path.endsWith("/channels")
				? [raw, { id: "11", type: 2, name: "cat" }]
				: raw,
		);
		const com = client.communities.resolve("sala");
		const list = await com.channels.list();
		expect(list.get("10")).toBeInstanceOf(Channel);
		expect(list.get("11")!.isCategory).toBe(true);
		const ch = await com.channels.fetch(10);
		expect(last().path).toBe("/communities/sala/channels/10");
		expect(ch.isForum).toBe(true);
		expect(ch.permissionsField.has("Comment")).toBe(true);
		expect(ch.community).toBe(com);
	});
	test("create valida e serializa", async () => {
		const { client, last } = mockClient(() => raw);
		const ch = client.communities.resolve("sala").channels;
		await ch.create({ name: "n", type: 1, parentId: "291034857736212480" });
		expect(last().body).toBe(
			'{"name":"n","type":1,"parent_id":291034857736212480}',
		);
		await ch.create({ name: "l", type: 3, url: "https://x.y" });
		expect(last().json.url).toBe("https://x.y");
		await expect(ch.create({ name: "", type: 1 })).rejects.toThrow(/name/);
		await expect(ch.create({ name: "n", type: 9 as any })).rejects.toThrow(
			/type/,
		);
		await expect(
			ch.create({ name: "n", type: 2, parentId: 1 }),
		).rejects.toThrow(/Categorias/);
		await expect(ch.create({ name: "n", type: 1, url: "x" })).rejects.toThrow(
			/url/,
		);
	});
	test("move/edit/delete", async () => {
		const { client, last } = mockClient(() => raw);
		const ch = client.communities.resolve("sala").channels;
		await ch.move({ channelId: 1, beforeId: 2, root: true });
		expect(last().method).toBe("PATCH");
		expect(last().json).toEqual({ channel_id: 1, before_id: 2, root: true });
		await ch.edit(1, { name: "x" });
		expect(last().path).toBe("/communities/sala/channels/1");
		await expect(ch.edit(1, {})).rejects.toBeInstanceOf(HauzValidationError);
		await ch.delete(1);
		expect(last().method).toBe("DELETE");
	});
	test("permissões de canal", async () => {
		const { client, last } = mockClient((c) =>
			c.method === "GET"
				? {
						role_permissions: [{ allowed_perms: 2, denied_perms: 0 }],
						member_permissions: [],
					}
				: c.json.allowed_perms === 0
					? reply(undefined, 204)
					: { allowed_perms: 2, denied_perms: 4 },
		);
		const ch = client.communities.resolve("sala").channels;
		const o = await ch.fetchPermissions(1);
		expect(o.rolePermissions[0]!.allowedPerms).toBe(2);
		expect(o.memberPermissions).toEqual([]);
		expect(
			await ch.setPermission(1, { roleId: 7, allowed: 2, denied: 4 }),
		).toEqual({ allowedPerms: 2, deniedPerms: 4 });
		expect(last().json).toEqual({
			role_id: 7,
			allowed_perms: 2,
			denied_perms: 4,
		});
		expect(
			await ch.setPermission(1, { profileId: 8, allowed: 0, denied: 0 }),
		).toBeNull();
		await ch.clearPermission(1, { roleId: 7 });
		expect(last().json).toEqual({
			role_id: 7,
			allowed_perms: 0,
			denied_perms: 0,
		});
		await expect(ch.setPermission(1, {})).rejects.toThrow(/exatamente um/);
		await expect(
			ch.setPermission(1, { roleId: 1, profileId: 2 }),
		).rejects.toBeInstanceOf(HauzValidationError);
	});
	test("fetchFeed e markSeen", async () => {
		const { client, last } = mockClient(() => [RAW_POST("1")]);
		const ch = client.communities.resolve("sala").channels;
		const posts = await ch.fetchFeed(5, { limit: 2 });
		expect(last().path).toBe("/communities/sala/channels/5/feed?limit=2");
		expect(posts[0]!.community!.name).toBe("sala");
		await ch.markSeen(5);
		expect(last().path).toBe("/communities/sala/channels/5/seen");
	});
});

describe("RoleManager", () => {
	const raw = {
		id: "1",
		name: "Mod",
		position: 10,
		permissions: 2,
		color: 0xff0000,
	};
	test("list/create/edit/delete", async () => {
		const { client, last } = mockClient((c) =>
			c.method === "GET" ? [raw] : raw,
		);
		const roles = client.communities.resolve("sala").roles;
		const list = await roles.list();
		expect(list.get("1")!.hexColor).toBe("#ff0000");
		await roles.create({
			name: "Mod",
			position: 10,
			permissions: 2,
			hoist: true,
		});
		expect(last().json).toEqual({
			name: "Mod",
			position: 10,
			permissions: 2,
			hoist: true,
		});
		await roles.edit(1, { color: 0 });
		expect(last().path).toBe("/communities/sala/roles/1");
		await roles.delete(1);
		expect(last().method).toBe("DELETE");
		await expect(roles.create({ name: "", position: 5 })).rejects.toThrow(
			/name/,
		);
		await expect(roles.create({ name: "x", position: 0 })).rejects.toThrow(
			/position/,
		);
		await expect(roles.create({ name: "x", position: 254 })).rejects.toThrow(
			/position/,
		);
		await expect(roles.edit(1, {})).rejects.toBeInstanceOf(HauzValidationError);
	});
});

describe("MemberManager", () => {
	test("list indexa por username", async () => {
		const { client, last } = mockClient(() => [
			{
				profile: { username: "bia" },
				roles: ["1"],
				joined_at: "2026-01-01T00:00:00Z",
				muted_until: "2999-01-01T00:00:00Z",
			},
			{ profile: { username: "ze" }, joined_at: "2026-01-01T00:00:00Z" },
		]);
		const m = await client.communities
			.resolve("sala")
			.members.list({ page: 1 });
		expect(last().path).toBe("/communities/sala/members?page=1");
		expect(m.get("bia")).toBeInstanceOf(Member);
		expect(m.get("bia")!.muted).toBe(true);
		expect(m.get("ze")!.muted).toBe(false);
		expect(m.get("ze")!.roles).toEqual([]);
		expect(String(m.get("bia"))).toBe("@bia");
	});
	test("addRole/removeRole mandam role_id inteiro", async () => {
		const { client, last } = mockClient();
		const members = client.communities.resolve("sala").members;
		await members.addRole("bia", "291034857736212480");
		expect(last().method).toBe("POST");
		expect(last().path).toBe("/communities/sala/members/bia/roles");
		expect(last().body).toBe('{"role_id":291034857736212480}');
		await members.removeRole("bia", 3);
		expect(last().method).toBe("DELETE");
		expect(last().body).toBe('{"role_id":3}');
	});
});

describe("ModerationManager", () => {
	const mod = () => {
		const m = mockClient((c) => (c.method === "GET" ? [] : {}));
		return { ...m, mod: m.client.communities.resolve("sala").moderation };
	};
	test("ações de usuário", async () => {
		const { mod, last } = mod_();
		await mod.ban("bia", "spam");
		expect(last().path).toBe("/communities/sala/mod/user/bia/ban");
		expect(last().json).toEqual({ reason: "spam" });
		await mod.unban("bia");
		expect(last().path).toEndWith("/unban");
		await mod.kick("bia", "r");
		expect(last().path).toEndWith("/kick");
		await mod.unmute("bia");
		expect(last().path).toEndWith("/unmute");
		await mod.mute("bia", 60, "r");
		expect(last().json).toEqual({ duration_minutes: 60, reason: "r" });
		await expect(mod.mute("bia", 0)).rejects.toThrow(/durationMinutes/);
		await expect(mod.mute("bia", 525601)).rejects.toThrow(HauzValidationError);
		await expect(mod.mute("bia", 1.5)).rejects.toThrow(HauzValidationError);
		await expect(mod.ban("bia", "x".repeat(501))).rejects.toThrow(/reason/);
	});
	function mod_() {
		return mod();
	}
	test("postagens", async () => {
		const { mod, last } = mod_();
		await mod.hidePost(9);
		expect(last().method).toBe("DELETE");
		expect(last().path).toBe("/communities/sala/mod/post/9");
		await mod.restorePost(9);
		expect(last().path).toBe("/communities/sala/mod/post/9/restore");
	});
	test("bans, pedidos, auditoria e denúncias", async () => {
		const m = mockClient((c) => {
			if (c.path.startsWith("/communities/sala/mod/bans"))
				return [
					{ profile: { username: "x" }, reason: "r", banned_until: null },
				];
			if (
				c.path.startsWith("/communities/sala/mod/requests") &&
				c.method === "GET"
			)
				return [
					{ profile: { username: "y" }, joined_at: "2026-01-01T00:00:00Z" },
				];
			if (c.path.startsWith("/communities/sala/audit-logs"))
				return [
					{
						id: "1",
						metadata: '{"a":1}',
						author: { username: "a" },
						created_at: "2026-01-01T00:00:00Z",
					},
					{ id: "2", metadata: "não é json", author: { username: "a" } },
				];
			if (
				c.path.startsWith("/communities/sala/mod/reports") &&
				c.method === "GET"
			)
				return [
					{
						id: "1",
						status: "OPEN",
						post: RAW_POST("5"),
						created_at: "2026-01-01T00:00:00Z",
					},
				];
			return {};
		});
		const mod = m.client.communities.resolve("sala").moderation;
		const bans = await mod.fetchBans();
		expect(bans[0]!.profile.username).toBe("x");
		expect(bans[0]!.bannedUntil).toBeNull();
		const reqs = await mod.fetchRequests();
		expect(reqs[0]!.joinedAt).toBeInstanceOf(Date);
		await mod.approveRequest("y");
		expect(m.last().path).toBe("/communities/sala/mod/requests/y/approve");
		await mod.rejectRequest("y");
		expect(m.last().path).toEndWith("/reject");
		const logs = await mod.fetchAuditLogs({ limit: 5 });
		expect(logs[0]!.data).toEqual({ a: 1 });
		expect(logs[1]!.data).toBeNull();
		expect(logs[0]!.author.username).toBe("a");
		const reports = await mod.fetchReports({ status: "OPEN", page: 0 });
		expect(m.last().path).toBe(
			"/communities/sala/mod/reports?page=0&status=OPEN",
		);
		expect(reports[0]!.post!.id).toBe("5");
		await mod.resolveReport(1, "DISMISSED", "n");
		expect(m.last().method).toBe("PATCH");
		expect(m.last().json).toEqual({ status: "DISMISSED", note: "n" });
		await expect(mod.resolveReport(1, "OPEN" as any)).rejects.toBeInstanceOf(
			HauzValidationError,
		);
	});
});

describe("RuleManager", () => {
	test("fetch/set/accept", async () => {
		const { client, last } = mockClient(() => ({
			community: { rules: [{ title: "A" }], version: 2, accepted: false },
			channel: null,
		}));
		const rules = client.communities.resolve("sala").rules;
		const r = await rules.fetch({ channelId: 4 });
		expect(last().path).toBe("/communities/sala/rules?channel_id=4");
		expect(r.community.version).toBe(2);
		expect(r.channel).toBeNull();
		await rules.set(new RulesBuilder().addRule("Respeito"), {
			channelId: "291034857736212480",
		});
		expect(last().method).toBe("PUT");
		expect(last().body).toBe(
			'{"channel_id":291034857736212480,"rules":[{"title":"Respeito"}]}',
		);
		await rules.set([{ title: "x" }]);
		expect(last().json).toEqual({ rules: [{ title: "x" }] });
		await expect(rules.set([{ title: "" }])).rejects.toThrow(/title/);
		await expect(rules.set("x" as any)).rejects.toThrow(/lista/);
		await rules.accept({
			communityVersion: 2,
			channelVersion: 1,
			channelId: 4,
		});
		expect(last().path).toBe("/communities/sala/rules/accept");
		expect(last().json).toEqual({
			community_version: 2,
			channel_version: 1,
			channel_id: 4,
		});
	});
});

describe("CommunityAppManager", () => {
	test("list/install/uninstall e App", async () => {
		const { client, last } = mockClient((c) =>
			c.method === "GET"
				? [
						{
							id: "5",
							profile: { username: "bot" },
							public: true,
							communities: 2,
						},
					]
				: {},
		);
		const apps = client.communities.resolve("sala").apps;
		const list = await apps.list();
		const app = list.get("5")!;
		expect(app).toBeInstanceOf(App);
		expect(app.inviteURL).toBe("https://hauz.dev/apps/bot/invite");
		await apps.install(5, 2);
		expect(last().path).toBe("/communities/sala/apps/5");
		expect(last().json).toEqual({ permissions: 2 });
		await apps.install(5);
		expect(last().body).toBe("");
		await app.install("outra", 0);
		expect(last().path).toBe("/communities/outra/apps/5");
		await app.uninstall("outra");
		expect(last().method).toBe("DELETE");
		await expect(apps.install("x")).rejects.toBeInstanceOf(TypeError);
	});
});

describe("CommunityEventManager", () => {
	const future = () => new Date(Date.now() + 86_400_000);
	test("list e create", async () => {
		const { client, last } = mockClient((c) =>
			c.method === "GET" ? [RAW_POST("1")] : { post: RAW_POST("2") },
		);
		const ev = client.communities.resolve("sala").events;
		expect((await ev.list({ limit: 1 }))[0]!.community!.name).toBe("sala");
		expect(last().path).toBe("/communities/sala/events?limit=1");
		const when = future();
		const p = await ev.create({
			title: "Meetup",
			startsAt: when,
			location: "Online",
			channelId: "291034857736212480",
		});
		expect(p.id).toBe("2");
		expect(last().body).toContain('"channel_id":291034857736212480');
		expect(last().json.starts_at).toBe(when.toISOString());
	});
	test("validações do corpo do evento", async () => {
		const { client, calls } = mockClient();
		const ev = client.communities.resolve("sala").events;
		await expect(ev.create({ title: "", startsAt: future() })).rejects.toThrow(
			/title/,
		);
		await expect(ev.create({ title: "t" } as any)).rejects.toThrow(/startsAt/);
		await expect(
			ev.create({ title: "x".repeat(201), startsAt: future() }),
		).rejects.toThrow(/title/);
		await expect(
			ev.create({ title: "t", startsAt: future(), content: "x".repeat(2001) }),
		).rejects.toThrow(/content/);
		await expect(
			ev.create({ title: "t", startsAt: future(), location: "x".repeat(201) }),
		).rejects.toThrow(/location/);
		await expect(
			ev.create({ title: "t", startsAt: new Date(Date.now() - 1000) }),
		).rejects.toThrow(/futuro/);
		await expect(
			ev.create({
				title: "t",
				startsAt: new Date(Date.now() + 366 * 86_400_000),
			}),
		).rejects.toThrow(/365/);
		await expect(ev.create({ title: "t", startsAt: "lixo" })).rejects.toThrow(
			/data válida/,
		);
		expect(calls).toHaveLength(0);
	});
});
