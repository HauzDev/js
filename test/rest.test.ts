import { describe, expect, test } from "bun:test";
import { HauzAPIError, HTTPError, intId, RateLimitError, REST } from "../src";
import { reply } from "./helpers";

function rest(
	fetchImpl: (url: string, init: RequestInit) => Response | Promise<Response>,
	opts: Partial<ConstructorParameters<typeof REST>[0]> = {},
) {
	const calls: Array<{ url: string; init: RequestInit }> = [];
	const r = new REST({
		token: "1.x",
		baseURL: "http://api.test/v1/",
		fetch: (async (url: any, init: any) => {
			calls.push({ url: String(url), init });
			return fetchImpl(String(url), init);
		}) as any,
		...opts,
	});
	return { r, calls };
}

describe("REST", () => {
	test("normalizeToken e authorization", () => {
		expect(REST.normalizeToken("1.x")).toBe("App 1.x");
		expect(REST.normalizeToken("  App 1.x ")).toBe("App 1.x");
		expect(REST.normalizeToken("app   1.x")).toBe("App 1.x");
		const { r } = rest(() => reply({}));
		expect(r.authorization).toBe("App 1.x");
		r.setToken("2.y");
		expect(r.authorization).toBe("App 2.y");
	});
	test("baseURL perde a barra final e usa padrão", () => {
		expect(rest(() => reply({})).r.baseURL).toBe("http://api.test/v1");
		expect(new REST({ token: "x" }).baseURL).toBe("https://hauz.dev/api/v1");
	});
	test("buildPath ignora undefined/null", () => {
		const { r } = rest(() => reply({}));
		expect(r.buildPath("/a")).toBe("/a");
		expect(r.buildPath("/a", { x: undefined, y: null })).toBe("/a");
		expect(r.buildPath("/a", { p: 0, q: "a b", t: false })).toBe(
			"/a?p=0&q=a+b&t=false",
		);
	});
	test("envia cabeçalhos, corpo JSON com inteiros de 64 bits e emite 'request'", async () => {
		const { r, calls } = rest(() => reply({ ok: true }));
		const seen: string[] = [];
		r.on("request", (i) => seen.push(`${i.method} ${i.path}`));
		expect(await r.post("/x", { id: intId("291034857736212480") })).toEqual({
			ok: true,
		});
		const init = calls[0]!.init;
		expect(calls[0]!.url).toBe("http://api.test/v1/x");
		expect(init.method).toBe("POST");
		expect((init.headers as any).Authorization).toBe("App 1.x");
		expect((init.headers as any)["Content-Type"]).toBe("application/json");
		expect(init.body).toBe('{"id":291034857736212480}');
		expect(seen).toEqual(["POST /x"]);
	});
	test("get/patch/put/delete usam o método certo; GET não leva corpo", async () => {
		const { r, calls } = rest(() => reply({}));
		await r.get("/a", { q: 1 });
		await r.patch("/a", { a: 1 });
		await r.put("/a", { a: 1 });
		await r.delete("/a");
		expect(calls.map((c) => c.init.method)).toEqual([
			"GET",
			"PATCH",
			"PUT",
			"DELETE",
		]);
		expect(calls[0]!.url).toBe("http://api.test/v1/a?q=1");
		expect(calls[0]!.init.body).toBeUndefined();
		expect(calls[3]!.init.body).toBeUndefined();
	});
	test("upload envia o Blob com o content-type", async () => {
		const { r, calls } = rest(() => reply({ id: "1" }));
		const data = new Blob(["abc"], { type: "image/png" });
		await r.request({
			method: "POST",
			path: "/media",
			file: { data, contentType: "image/png" },
		});
		expect(calls[0]!.init.body).toBe(data);
		expect((calls[0]!.init.headers as any)["Content-Type"]).toBe("image/png");
	});
	test("204 e corpo vazio devolvem undefined; IDs grandes viram texto", async () => {
		expect(
			await rest(() => new Response(null, { status: 204 })).r.get("/x"),
		).toBeUndefined();
		expect(
			await rest(() => reply('{"id":291034857736212480}')).r.get("/x"),
		).toEqual({ id: "291034857736212480" });
	});
	test("erro com JSON vira HauzAPIError", async () => {
		const { r } = rest(() => reply({ code: 14 }, 403));
		const e = (await r.get("/x").catch((e) => e)) as HauzAPIError;
		expect(e).toBeInstanceOf(HauzAPIError);
		expect(e.status).toBe(403);
		expect(e.code).toBe(14);
		expect(e.method).toBe("GET");
		expect(e.path).toBe("/x");
	});
	test("erro sem JSON vira HTTPError", async () => {
		const { r } = rest(() => new Response("<html>", { status: 502 }));
		const e = (await r.get("/x").catch((e) => e)) as HTTPError;
		expect(e).toBeInstanceOf(HTTPError);
		expect(e.status).toBe(502);
	});
	test("falha de rede e timeout viram HTTPError", async () => {
		const net = rest(() => {
			throw new Error("boom");
		});
		const e1 = (await net.r.get("/x").catch((e) => e)) as HTTPError;
		expect(e1).toBeInstanceOf(HTTPError);
		expect(e1.status).toBeNull();
		expect(e1.message).toContain("boom");
		// simula o aborto como o fetch real faria
		const abortFetch = (async (_u: any, init: any) =>
			new Promise((_res, rej) =>
				init.signal.addEventListener("abort", () => rej(init.signal.reason)),
			)) as any;
		const r2 = new REST({
			token: "x",
			baseURL: "http://a",
			timeout: 20,
			fetch: abortFetch,
		});
		const e2 = (await r2.get("/x").catch((e) => e)) as HTTPError;
		expect(e2).toBeInstanceOf(HTTPError);
		expect(e2.message).toContain("Tempo esgotado");
	});

	describe("ratelimit", () => {
		test("espera e repete sozinho, emitindo 'rateLimit'", async () => {
			let n = 0;
			const { r, calls } = rest(() =>
				n++ === 0
					? reply({ code: 4, end_at: Date.now() + 30 }, 429)
					: reply({ ok: 1 }),
			);
			const infos: any[] = [];
			r.on("rateLimit", (i) => infos.push(i));
			expect(await r.get("/x")).toEqual({ ok: 1 });
			expect(calls).toHaveLength(2);
			expect(infos).toHaveLength(1);
			expect(infos[0].willRetry).toBe(true);
		});
		test("retryOnRateLimit=false lança RateLimitError", async () => {
			const { r, calls } = rest(
				() => reply({ code: 4, end_at: Date.now() + 10 }, 429),
				{ retryOnRateLimit: false },
			);
			expect(await r.get("/x").catch((e) => e)).toBeInstanceOf(RateLimitError);
			expect(calls).toHaveLength(1);
		});
		test("espera maior que maxRateLimitWait desiste sem repetir", async () => {
			const { r, calls } = rest(
				() => reply({ code: 4, end_at: Date.now() + 60_000 }, 429),
				{ maxRateLimitWait: 100 },
			);
			expect(await r.get("/x").catch((e) => e)).toBeInstanceOf(RateLimitError);
			expect(calls).toHaveLength(1);
		});
		test("respeita maxRateLimitRetries", async () => {
			const { r, calls } = rest(
				() => reply({ code: 4, end_at: Date.now() }, 429),
				{ maxRateLimitRetries: 2 },
			);
			expect(await r.get("/x").catch((e) => e)).toBeInstanceOf(RateLimitError);
			expect(calls).toHaveLength(3);
		});
	});
});
