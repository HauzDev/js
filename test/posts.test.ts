import { describe, expect, test } from "bun:test";
import { HauzValidationError, PollBuilder, Post, PostBuilder } from "../src";
import { mockClient, RAW_POST } from "./helpers";

const post = () => mockClient(() => ({ post: RAW_POST() }));

describe("PostManager.create", () => {
	test("texto simples", async () => {
		const { client, last } = post();
		const p = await client.posts.create("oi");
		expect(p).toBeInstanceOf(Post);
		expect(last().method).toBe("POST");
		expect(last().path).toBe("/posts");
		expect(last().json).toEqual({ data: [{ type: "TEXT", content: "oi" }] });
		expect(p.content).toBe("olá");
	});
	test("comunidade, canal, pai e título vão como inteiros de 64 bits", async () => {
		const { client, last } = post();
		const p = await client.posts.create(
			new PostBuilder()
				.setTitle("T")
				.setContent("c")
				.setCommunity("sala", "291034857736212000")
				.setParent("291034857736212001"),
		);
		expect(last().body).toContain('"channel_id":291034857736212000');
		expect(last().body).toContain('"parent_id":291034857736212001');
		expect(last().json.community).toBe("sala");
		expect(last().json.title).toBe("T");
		expect(p.community?.name).toBe("sala");
	});
	test("enquete e imagens", async () => {
		const { client, last } = post();
		await client.posts.create({
			images: ["p1"],
			poll: new PollBuilder().setTitle("?").setOptions("a", "b"),
		});
		expect(last().json.data.map((d: any) => d.type)).toEqual(["IMAGE", "POLL"]);
	});
	test("validações locais não chamam a API", async () => {
		const { client, calls } = post();
		await expect(client.posts.create({})).rejects.toThrow(/conteúdo/);
		await expect(
			client.posts.create({ content: "x", community: "sala" }),
		).rejects.toThrow(/channelId/);
		await expect(
			client.posts.create({ content: "x", title: "t".repeat(301) }),
		).rejects.toBeInstanceOf(HauzValidationError);
		await expect(
			client.posts.create({ content: "x".repeat(5001) }),
		).rejects.toBeInstanceOf(HauzValidationError);
		await expect(
			client.posts.create({ content: "x", parentId: "abc" }),
		).rejects.toBeInstanceOf(TypeError);
		expect(calls).toHaveLength(0);
	});
});

describe("PostManager leitura e cache", () => {
	test("fetch usa cache e force ignora", async () => {
		const { client, calls } = mockClient(() => RAW_POST("5"));
		const a = await client.posts.fetch(5);
		const b = await client.posts.fetch("5");
		expect(a).toBe(b);
		expect(calls).toHaveLength(1);
		await client.posts.fetch(5, { force: true });
		expect(calls).toHaveLength(2);
		expect(calls[0]!.path).toBe("/posts/5");
	});
	test("cache: false não guarda", async () => {
		const { client, calls } = mockClient(() => RAW_POST("5"), { cache: false });
		await client.posts.fetch(5);
		await client.posts.fetch(5);
		expect(calls).toHaveLength(2);
	});
	test("opções de cache são aplicadas", () => {
		const { client } = mockClient(undefined, {
			cache: { maxSize: 7, ttl: 1000 },
		});
		expect(client.posts.cache.maxSize).toBe(7);
		expect(client.profiles.cache.ttl).toBe(1000);
	});
	test("fetchComments com paginação e cache", async () => {
		const { client, last } = mockClient(() => [RAW_POST("1"), RAW_POST("2")]);
		const list = await client.posts.fetchComments(9, { page: 1, limit: 10 });
		expect(last().path).toBe("/posts/9/comments?page=1&limit=10");
		expect(list.map((p) => p.id)).toEqual(["1", "2"]);
		expect(client.posts.cache.has("2")).toBe(true);
	});
	test("paginação inválida", async () => {
		const { client } = mockClient(() => []);
		await expect(client.posts.fetchComments(1, { page: -1 })).rejects.toThrow(
			/page/,
		);
		await expect(client.posts.fetchComments(1, { limit: 51 })).rejects.toThrow(
			/limit/,
		);
		await expect(client.posts.fetchComments(1, { limit: 0 })).rejects.toThrow(
			/limit/,
		);
		await expect(client.posts.fetchComments(1, { page: 1.5 })).rejects.toThrow(
			/page/,
		);
	});
});

describe("PostManager edição", () => {
	test("edit envia título e fragmentos", async () => {
		const { client, last } = post();
		await client.posts.edit(3, { title: "novo", content: "txt" });
		expect(last().method).toBe("PATCH");
		expect(last().path).toBe("/posts/3");
		expect(last().json).toEqual({
			title: "novo",
			data: [{ type: "TEXT", content: "txt" }],
		});
		await client.posts.edit(3, { title: "só título" });
		expect(last().json).toEqual({ title: "só título" });
	});
	test("edit sem campos falha; delete", async () => {
		const { client, last } = post();
		await expect(client.posts.edit(3, {})).rejects.toBeInstanceOf(
			HauzValidationError,
		);
		await client.posts.delete(3);
		expect(last().method).toBe("DELETE");
		expect(last().path).toBe("/posts/3");
	});
});

describe("repost, quote, votos, enquetes, denúncias", () => {
	test("repost sem e com destino", async () => {
		const { client, last } = post();
		await client.posts.repost(1);
		expect(last().path).toBe("/posts/1/repost");
		expect(last().json).toEqual({});
		await client.posts.repost(1, {
			community: "sala",
			channelId: "291034857736212000",
		});
		expect(last().body).toContain('"channel_id":291034857736212000');
		await expect(client.posts.repost(1, { community: "sala" })).rejects.toThrow(
			/channelId/,
		);
	});
	test("quote", async () => {
		const { client, last } = post();
		await client.posts.quote(1, {
			content: "bom",
			community: "sala",
			channelId: 4,
		});
		expect(last().path).toBe("/posts/1/quote");
		expect(last().json).toEqual({
			data: [{ type: "TEXT", content: "bom" }],
			community: "sala",
			channel_id: 4,
		});
		await expect(
			client.posts.quote(1, { content: "x", community: "sala" }),
		).rejects.toThrow(/channelId/);
		await expect(
			client.posts.quote(1, { title: "t".repeat(301) }),
		).rejects.toBeInstanceOf(HauzValidationError);
	});
	test("like/changeVote/removeVote", async () => {
		const { client, last } = mockClient((c) =>
			c.method === "POST"
				? { liked: true }
				: c.method === "PATCH"
					? { changed: true }
					: { deleted: true },
		);
		expect(await client.posts.like(1)).toBe(true);
		expect(last().json).toEqual({ type: "UPVOTE" });
		expect(await client.posts.like(1, "DOWNVOTE")).toBe(true);
		expect(await client.posts.changeVote(1, "UPVOTE")).toBe(true);
		expect(last().method).toBe("PATCH");
		expect(await client.posts.removeVote(1)).toBe(true);
		expect(last().method).toBe("DELETE");
		expect(last().path).toBe("/posts/1/like");
		await expect(client.posts.like(1, "X" as any)).rejects.toThrow(/UPVOTE/);
		await expect(client.posts.changeVote(1, "X" as any)).rejects.toThrow(
			HauzValidationError,
		);
	});
	test("votePoll e fetchPollResults", async () => {
		const { client, last } = mockClient((c) =>
			c.method === "GET"
				? {
						fragment_id: "9",
						title: "t",
						ended: false,
						ends_at: "2027-01-01T00:00:00Z",
						total: 3,
						my_vote: null,
						options: [],
					}
				: {},
		);
		await client.posts.votePoll(1, 2, "291034857736212480");
		expect(last().path).toBe("/posts/1/polls/2/vote");
		expect(last().body).toBe('{"option_id":291034857736212480}');
		const r = await client.posts.fetchPollResults(1, 2);
		expect(last().path).toBe("/posts/1/polls/2/votes");
		expect(r.fragmentId).toBe("9");
		expect(r.endsAt).toBeInstanceOf(Date);
		expect(r.total).toBe(3);
	});
	test("report valida motivo e detalhes", async () => {
		const { client, last } = post();
		await client.posts.report(1, "SPAM", "lixo");
		expect(last().path).toBe("/posts/1/report");
		expect(last().json).toEqual({ reason: "SPAM", details: "lixo" });
		await client.posts.report(1, "OTHER");
		expect(last().json).toEqual({ reason: "OTHER" });
		await expect(client.posts.report(1, "NADA" as any)).rejects.toThrow(
			/Motivo/,
		);
		await expect(
			client.posts.report(1, "SPAM", "x".repeat(1001)),
		).rejects.toThrow(/details/);
	});
	test("markSeen e markManySeen", async () => {
		const { client, last } = post();
		await client.posts.markSeen(7);
		expect(last().path).toBe("/posts/7/seen");
		await client.posts.markManySeen(["291034857736212480", 2]);
		expect(last().json).toEqual({ post_ids: ["291034857736212480", "2"] });
		await expect(client.posts.markManySeen([])).rejects.toThrow(/1 a 100/);
		await expect(
			client.posts.markManySeen(Array(101).fill(1)),
		).rejects.toBeInstanceOf(HauzValidationError);
	});
	test("IDs inválidos nunca chegam ao caminho", async () => {
		const { client, calls } = post();
		await expect(client.posts.fetch("../admin")).rejects.toBeInstanceOf(
			TypeError,
		);
		await expect(client.posts.delete("1/2")).rejects.toBeInstanceOf(TypeError);
		expect(calls).toHaveLength(0);
	});
});
