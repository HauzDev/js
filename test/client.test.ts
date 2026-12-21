import { afterAll, beforeAll, expect, test } from "bun:test";
import {
	Client,
	HauzAPIError,
	HauzValidationError,
	intId,
	NotificationFlagsBitField,
	PermissionsBitField,
	PollBuilder,
	PostBuilder,
	parseJSON,
	RateLimitError,
	stringifyJSON,
} from "../src";

let server: ReturnType<typeof Bun.serve>;
let base: string;
const seen: Array<{
	method: string;
	path: string;
	body: string;
	auth: string | null;
}> = [];
let limited = 0;
const gwMessages: any[] = [];

beforeAll(() => {
	server = Bun.serve({
		port: 0,
		async fetch(req, srv) {
			const url = new URL(req.url);
			const path = url.pathname.replace("/api/v1", "");
			if (path === "/apps/gateway") {
				if (!req.headers.get("authorization")?.startsWith("App "))
					return new Response("{}", { status: 401 });
				return srv.upgrade(req, { data: undefined })
					? undefined
					: new Response("no", { status: 400 });
			}
			const body = await req.text();
			seen.push({
				method: req.method,
				path: path + url.search,
				body,
				auth: req.headers.get("authorization"),
			});
			const json = (o: unknown, status = 200) =>
				new Response(typeof o === "string" ? o : JSON.stringify(o), {
					status,
					headers: { "content-type": "application/json" },
				});
			if (path === "/user/me")
				return json('{"id":291034857736212480,"username":"meu_app"}');
			if (path === "/user/profile")
				return json(
					'{"username":"meu_app","name":"Meu App","app_id":291034857736212480,"reputation":0}',
				);
			if (path === "/posts" && req.method === "POST") {
				if (body.includes("erro"))
					return json({ code: 1004, timestamp: "2026-12-18T12:00:00Z" }, 400);
				return json(
					`{"post":{"id":291034857736212481,"type":"POST","fragments":[{"id":1,"type":"TEXT","content":"x"}],"author":{"username":"meu_app"},"score":0,"created_at":"2026-12-18T12:00:00Z"}}`,
					201,
				);
			}
			if (path === "/limited") {
				if (limited++ === 0)
					return json({ code: 4, end_at: Date.now() + 100 }, 429);
				return json({ ok: true });
			}
			if (path === "/communities/sala/members/x/roles")
				return new Response(null, { status: 204 });
			if (path === "/blocked") return json({ code: 12 }, 403);
			return json({ code: 11 }, 404);
		},
		websocket: {
			open(ws) {
				ws.send(JSON.stringify({ type: "ready" }));
			},
			message(ws, m) {
				const msg = JSON.parse(String(m));
				gwMessages.push(msg);
				if (msg.type === "subscribe") {
					ws.send(
						JSON.stringify({
							type: "subscribed",
							community: msg.community,
							events: msg.events,
						}),
					);
					ws.send(
						JSON.stringify({
							type: "post",
							event: "COMMENT_CREATED",
							community: msg.community,
							post: {
								id: "291034857736212490",
								type: "POST",
								fragments: [],
								author: { username: "bia" },
								score: 0,
								created_at: "2026-12-18T12:00:00Z",
							},
						}),
					);
				}
				if (msg.type === "subscribe_notifications") {
					ws.send(
						JSON.stringify({
							type: "notification",
							notification: {
								id: 300111,
								type: "MENTION",
								post_id: 1,
								actor: { username: "bia" },
								created_at: "2026-12-18T12:00:00Z",
							},
						}),
					);
				}
			},
		},
	});
	base = `http://localhost:${server.port}/api/v1`;
});
afterAll(() => server.stop(true));

test("json preserva ids de 64 bits e serializa inteiros", () => {
	expect(
		parseJSON<any>('{"id":291034857736212480,"n":5,"s":"123456789012345678"}'),
	).toEqual({ id: "291034857736212480", n: 5, s: "123456789012345678" });
	expect(
		stringifyJSON({ parent_id: intId("291034857736212480"), a: "b" }),
	).toBe('{"parent_id":291034857736212480,"a":"b"}');
});

test("login, post, erro de rota, 204, 403, ratelimit e gateway", async () => {
	const client = new Client({
		baseURL: base,
		notifications: new NotificationFlagsBitField(["Mention"]).bitfield,
		communities: { sala: 3 },
	});
	const events: string[] = [];
	client.on("postCreate", () => events.push("post"));
	client.on("commentCreate", (p) =>
		events.push("comment:" + p.id + ":" + p.community?.name),
	);
	client.on("notification", (n) =>
		events.push("notif:" + n.type + ":" + n.actor?.username),
	);
	await client.login("1.segredo");
	expect(client.user.id).toBe("291034857736212480");
	expect(client.user.appId).toBe("291034857736212480");
	expect(seen[0]!.auth).toBe("App 1.segredo");

	const post = await client.posts.create(
		new PostBuilder()
			.setTitle("t")
			.setContent("oi")
			.setCommunity("sala", "291034857736212000")
			.setParent("5"),
	);
	expect(post.id).toBe("291034857736212481");
	expect(post.content).toBe("x");
	const sent = seen.find((s) => s.path === "/posts")!;
	expect(sent.body).toContain('"channel_id":291034857736212000');
	expect(sent.body).toContain('"parent_id":5');

	const err = await client.posts.create("erro").catch((e) => e);
	expect(err).toBeInstanceOf(HauzAPIError);
	expect(err.code).toBe(1004);
	expect(err.description).toBe("Postagem em comunidade sem channel_id.");

	await client.communities.resolve("sala").members.addRole("x", "7");
	expect(seen.find((s) => s.path.endsWith("/roles"))!.body).toBe(
		'{"role_id":7}',
	);

	const blocked: any = await client.rest.get("/blocked").catch((e) => e);
	expect(blocked.blockedForApps).toBe(true);

	expect(await client.rest.get("/limited")).toEqual({ ok: true }); // retry automático
	const strict = new Client({
		baseURL: base,
		rest: { retryOnRateLimit: false },
	});
	strict.rest.setToken("1.x");
	limited = 0;
	expect(await strict.rest.get("/limited").catch((e) => e)).toBeInstanceOf(
		RateLimitError,
	);

	await expect(
		client.posts.create({ content: "x".repeat(5001) }),
	).rejects.toBeInstanceOf(HauzValidationError);
	expect(() =>
		new PollBuilder().setTitle("a").addOptions("só uma").toJSON(),
	).toThrow(HauzValidationError);

	await Bun.sleep(100);
	expect(events).toContain("comment:291034857736212490:sala");
	expect(events).toContain("notif:MENTION:bia");
	expect(
		gwMessages.some(
			(m) => m.type === "subscribe" && m.community === "sala" && m.events === 3,
		),
	).toBe(true);
	client.destroy();
});

test("login com token inválido no gateway rejeita", async () => {
	const c = new Client({ baseURL: base });
	expect(c.login("")).rejects.toThrow();
});

test("permissões", () => {
	const p = new PermissionsBitField(["Post", "Comment"]);
	expect(p.has("Post")).toBe(true);
	expect(p.has("Admin")).toBe(false);
	expect(p.bitfield).toBe(6);
	expect(p.toArray()).toEqual(["Post", "Comment"]);
});
