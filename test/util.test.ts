import { describe, expect, test } from "bun:test";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	BitField,
	Cache,
	Collection,
	CommunityEventsBitField,
	camelize,
	HauzValidationError,
	intId,
	Limits,
	NotificationFlagsBitField,
	PermissionsBitField,
	parseJSON,
	stringifyJSON,
} from "../src";
import { resolveFile } from "../src/util/files";
import { pathId } from "../src/util/json";

describe("Collection", () => {
	const make = () =>
		new Collection<string, number>([
			["a", 1],
			["b", 2],
			["c", 3],
		]);
	test("first/last", () => {
		const c = make();
		expect(c.first()).toBe(1);
		expect(c.first(2)).toEqual([1, 2]);
		expect(c.last()).toBe(3);
		expect(new Collection().first()).toBeUndefined();
		expect(new Collection().last()).toBeUndefined();
	});
	test("find/filter/map/some/every/reduce/toArray", () => {
		const c = make();
		expect(c.find((v) => v > 1)).toBe(2);
		expect(c.find((v) => v > 9)).toBeUndefined();
		const f = c.filter((v, k) => v > 1 && k !== "c");
		expect(f).toBeInstanceOf(Collection);
		expect([...f.keys()]).toEqual(["b"]);
		expect(c.map((v, k) => k + v)).toEqual(["a1", "b2", "c3"]);
		expect(c.some((v) => v === 3)).toBe(true);
		expect(c.some((v) => v === 4)).toBe(false);
		expect(c.every((v) => v > 0)).toBe(true);
		expect(c.every((v) => v > 1)).toBe(false);
		expect(c.reduce((a, v) => a + v, 10)).toBe(16);
		expect(c.toArray()).toEqual([1, 2, 3]);
	});
});

describe("Cache", () => {
	test("LRU: remove o menos usado ao passar de maxSize", () => {
		const c = new Cache<string, number>({ maxSize: 2 });
		c.set("a", 1).set("b", 2);
		c.get("a"); // a vira o mais recente
		c.set("c", 3);
		expect(c.has("b")).toBe(false);
		expect(c.get("a")).toBe(1);
		expect(c.get("c")).toBe(3);
		expect(c.size).toBe(2);
	});
	test("ttl expira entradas", async () => {
		const c = new Cache<string, number>({ ttl: 20 });
		c.set("a", 1);
		expect(c.get("a")).toBe(1);
		await Bun.sleep(40);
		expect(c.get("a")).toBeUndefined();
		expect(c.has("a")).toBe(false);
	});
	test("get de chave ausente, delete e clear", () => {
		const c = new Cache<string, number>();
		expect(c.get("x")).toBeUndefined();
		c.set("a", 1);
		expect(c.delete("a")).toBe(true);
		c.set("b", 2);
		c.clear();
		expect(c.size).toBe(0);
	});
	test("padrões", () => {
		const c = new Cache();
		expect(c.maxSize).toBe(1_000_000);
		expect(c.ttl).toBe(0);
	});
});

describe("BitField", () => {
	test("has/any/add/remove/toArray/valueOf/toJSON", () => {
		const p = new PermissionsBitField(["Post", "Comment"]);
		expect(p.bitfield).toBe(6);
		expect(p.has(["Post", "Comment"])).toBe(true);
		expect(p.has(["Post", "Pin"])).toBe(false);
		expect(p.any(["Post", "Pin"])).toBe(true);
		expect(p.any("Pin")).toBe(false);
		p.add("Pin", ["ManageApps"]).remove("Post");
		expect(p.toArray()).toEqual(["Comment", "Pin", "ManageApps"]);
		expect(Number(p)).toBe(p.valueOf());
		expect(JSON.stringify({ p })).toBe(`{"p":${p.bitfield}}`);
	});
	test("aceita número, outro BitField e rejeita flag inválida", () => {
		const a = new PermissionsBitField(2);
		expect(new PermissionsBitField(a).bitfield).toBe(2);
		expect(() => new PermissionsBitField("Nope" as any)).toThrow(RangeError);
		expect(BitField.resolve({ A: 1, B: 2 }, ["A", "B"])).toBe(3);
	});
	test("hasWithAdmin trata Admin como tudo", () => {
		const admin = new PermissionsBitField("Admin");
		expect(admin.has("Post")).toBe(false);
		expect(admin.hasWithAdmin("Post")).toBe(true);
		expect(new PermissionsBitField().hasWithAdmin("Post")).toBe(false);
	});
	test("All e flags de notificação/eventos", () => {
		expect(NotificationFlagsBitField.All).toBe(2 ** 28 - 1);
		expect(new NotificationFlagsBitField(["Follow", "Mention"]).bitfield).toBe(
			1 | (1 << 9),
		);
		expect(CommunityEventsBitField.All).toBe(3);
		expect(
			new CommunityEventsBitField(["PostCreated", "CommentCreated"]).bitfield,
		).toBe(3);
		expect(PermissionsBitField.All).toBe(2 ** 15 - 1);
	});
});

describe("json", () => {
	test("parseJSON preserva IDs grandes, inclusive aninhados, e ignora o conteúdo de strings", () => {
		expect(
			parseJSON<any>(
				'{"a":[291034857736212480,1.5,-3,1e3],"s":"x 123456789012345678 \\" 99"}',
			),
		).toEqual({
			a: ["291034857736212480", 1.5, -3, 1000],
			s: 'x 123456789012345678 " 99',
		});
		expect(parseJSON("null")).toBeNull();
		expect(() => parseJSON("{")).toThrow();
	});
	test("intId/pathId validam", () => {
		expect(intId(5).toJSON()).toBe("__HZ_INT__5__");
		expect(
			stringifyJSON({ a: intId(123456789012345678n), b: [intId("7")] }),
		).toBe('{"a":123456789012345678,"b":[7]}');
		expect(() => intId("abc")).toThrow(TypeError);
		expect(() => intId("-1")).toThrow(/"id"/);
		expect(() => pathId("../x", "post")).toThrow(/"post"/);
		expect(pathId(42)).toBe("42");
		expect(pathId(10n)).toBe("10");
	});
	test("camelize converte chaves e datas", () => {
		const out = camelize<any>({
			created_at: "2026-12-18T12:00:00Z",
			muted_until: "2027-01-01T00:00:00Z",
			nested: [{ a_b: 1, x_at: 5 }],
			s: "x",
		});
		expect(out.createdAt).toBeInstanceOf(Date);
		expect(out.mutedUntil).toBeInstanceOf(Date);
		expect(out.nested).toEqual([{ aB: 1, xAt: 5 }]);
		expect(camelize(null)).toBeNull();
		expect(camelize(3)).toBe(3);
	});
});

describe("resolveFile", () => {
	test("Blob, ArrayBuffer, Uint8Array", async () => {
		const b = await resolveFile(new Blob(["x"], { type: "image/png" }));
		expect(b.contentType).toBe("image/png");
		expect((await resolveFile(new Blob(["x"]))).contentType).toBe(
			"application/octet-stream",
		);
		expect((await resolveFile(new Blob(["x"]), "image/gif")).contentType).toBe(
			"image/gif",
		);
		const ab = await resolveFile(
			new Uint8Array([1, 2, 3]).buffer,
			"image/webp",
		);
		expect(ab.data.size).toBe(3);
		const view = new Uint8Array([9, 1, 2, 3]).subarray(1);
		const v = await resolveFile(view);
		expect(new Uint8Array(await v.data.arrayBuffer())).toEqual(
			new Uint8Array([1, 2, 3]),
		);
	});
	test("caminho no disco usa a extensão", async () => {
		const dir = await mkdtemp(join(tmpdir(), "hauz-"));
		const f = join(dir, "a.JPG");
		await writeFile(f, "abc");
		const r = await resolveFile(f);
		expect(r.contentType).toBe("image/jpeg");
		expect(r.data.size).toBe(3);
		const g = join(dir, "a.bin");
		await writeFile(g, "abc");
		expect((await resolveFile(g)).contentType).toBe("application/octet-stream");
		expect((await resolveFile(g, "video/mp4")).contentType).toBe("video/mp4");
	});
	test("tipo inválido", async () => {
		await expect(resolveFile(123 as any)).rejects.toBeInstanceOf(
			HauzValidationError,
		);
	});
});

test("Limits é exportado", () => {
	expect(Limits.PostText).toBe(5000);
});
