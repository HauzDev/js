import { describe, expect, test } from "bun:test";
import {
	describeRouteError,
	GatewayError,
	GatewayErrorCodes,
	HauzAPIError,
	HauzError,
	HauzValidationError,
	HTTPError,
	RateLimitError,
	ROUTE_ERRORS,
} from "../src";

describe("erros", () => {
	test("hierarquia e name", () => {
		const e = new HauzValidationError("x");
		expect(e).toBeInstanceOf(HauzError);
		expect(e).toBeInstanceOf(Error);
		expect(e.name).toBe("HauzValidationError");
		expect(new HTTPError("m", null, "GET", "/x").name).toBe("HTTPError");
	});
	test("HauzAPIError usa a descrição da rota, depois a geral", () => {
		const a = new HauzAPIError(400, "POST", "/posts", {
			code: 1004,
			timestamp: "2026-12-18T12:00:00Z",
		});
		expect(a.code).toBe(1004);
		expect(a.status).toBe(400);
		expect(a.description).toBe("Postagem em comunidade sem channel_id.");
		expect(a.timestamp).toBeInstanceOf(Date);
		expect(a.message).toContain("[400/1004] POST /posts");
		const b = new HauzAPIError(404, "GET", "/qualquer", { code: 11 });
		expect(b.description).not.toBe("Erro desconhecido.");
		expect(b.notFound).toBe(true);
		const c = new HauzAPIError(500, "GET", "/x");
		expect(c.code).toBe(500);
		expect(c.description).toBe("Erro desconhecido.");
		expect(c.timestamp).toBeUndefined();
		expect(
			new HauzAPIError(400, "GET", "/x", { code: 5, message: "custom" })
				.message,
		).toContain("custom");
	});
	test("getters blockedForApps / unauthenticated", () => {
		expect(
			new HauzAPIError(403, "GET", "/x", { code: 12 }).blockedForApps,
		).toBe(true);
		expect(
			new HauzAPIError(403, "GET", "/x", { code: 14 }).blockedForApps,
		).toBe(false);
		expect(
			new HauzAPIError(401, "GET", "/x", { code: 1 }).unauthenticated,
		).toBe(true);
	});
	test("RateLimitError", () => {
		const end = Date.now() + 5000;
		const r = new RateLimitError("GET", "/x", { end_at: end }, "3");
		expect(r).toBeInstanceOf(HauzAPIError);
		expect(r.status).toBe(429);
		expect(r.code).toBe(4);
		expect(r.endAt.getTime()).toBe(end);
		expect(r.retryAfter).toBe(3);
		const r2 = new RateLimitError("GET", "/x", { end_at: end });
		expect(r2.retryAfter).toBeGreaterThan(4);
		expect(
			new RateLimitError("GET", "/x", undefined).endAt.getTime(),
		).toBeGreaterThan(Date.now());
	});
	test("GatewayError", () => {
		const e = new GatewayError(GatewayErrorCodes.NotInstalled, "sala");
		expect(e.code).toBe(3);
		expect(e.community).toBe("sala");
		expect(e.message).toContain("não está instalado");
		expect(e.message).toContain("sala");
		expect(new GatewayError(99).message).toBe("Erro do gateway.");
		expect(new GatewayError(1, undefined, "msg").message).toBe("msg");
		expect(new GatewayError(1).community).toBeUndefined();
	});
	test("HTTPError guarda a causa", () => {
		const cause = new Error("c");
		const e = new HTTPError("m", 502, "GET", "/p", cause);
		expect(e.cause).toBe(cause);
		expect(e.status).toBe(502);
	});
});

describe("describeRouteError", () => {
	test("casa por método + padrão de rota", () => {
		expect(describeRouteError("PATCH", "/posts/123", 1003)).toMatch(
			/não editável/,
		);
		expect(describeRouteError("patch", "/posts/123?x=1", 1003)).toMatch(
			/não editável/,
		);
		expect(describeRouteError("POST", "/events/9/attendees", 1002)).toBe(
			"O evento já começou.",
		);
		expect(describeRouteError("POST", "/communities/sala/apps/5", 5)).toBe(
			"App já instalado.",
		);
	});
	test("o mesmo código muda conforme a rota; desconhecido → undefined", () => {
		expect(describeRouteError("POST", "/posts/1/like", 1001)).not.toBe(
			describeRouteError("PATCH", "/posts/1/like", 1001),
		);
		expect(describeRouteError("GET", "/nada", 1001)).toBeUndefined();
		expect(describeRouteError("POST", "/posts", 9999)).toBeUndefined();
	});
	test("toda entrada de ROUTE_ERRORS tem método, rota e erros", () => {
		expect(ROUTE_ERRORS.length).toBeGreaterThan(20);
		for (const e of ROUTE_ERRORS) {
			expect(e.route.startsWith("/")).toBe(true);
			expect(Object.keys(e.errors).length).toBeGreaterThan(0);
			// a primeira descrição de cada entrada é alcançável
			const code = Number(Object.keys(e.errors)[0]);
			const path = e.route.replace(/:[a-zA-Z_-]+/g, "abc");
			expect(describeRouteError(e.method, path, code)).toBeDefined();
		}
	});
});
