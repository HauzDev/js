import { describe, expect, test } from "bun:test"
import { EventBuilder, HauzValidationError, PollBuilder, PostBuilder, RulesBuilder } from "../src"
import { buildFragments, checkPostTitle, resolvePostOptions, toISO } from "../src/builders"

describe("PollBuilder", () => {
  test("monta e valida", () => {
    const p = new PollBuilder().setTitle("Q?").addOptions("A", "B").addOptions("C").setDuration(60)
    expect(p.toJSON()).toEqual({ type: "POLL", title: "Q?", options: ["A", "B", "C"], ends_at: 60 })
    expect(new PollBuilder().setTitle("x").setOptions("1", "2").toJSON().ends_at).toBe(1440)
  })
  test("construtor aceita dados", () => {
    const p = new PollBuilder({ title: "t", options: ["a", "b"], endsInMinutes: 5 })
    expect(p.toJSON().ends_at).toBe(5)
  })
  test("erros de validação", () => {
    const ok = () => new PollBuilder().setTitle("t").setOptions("a", "b")
    expect(() => new PollBuilder().setOptions("a", "b").toJSON()).toThrow(HauzValidationError)
    expect(() => new PollBuilder().setTitle("t").setOptions("a").toJSON()).toThrow(/2 a 10/)
    expect(() => new PollBuilder().setTitle("t").setOptions(...Array(11).fill("x")).toJSON()).toThrow(HauzValidationError)
    expect(() => new PollBuilder().setTitle("t").setOptions("a", "").toJSON()).toThrow(/vazias/)
    expect(() => ok().setDuration(0).toJSON()).toThrow(/duração/)
    expect(() => ok().setDuration(50401).toJSON()).toThrow(HauzValidationError)
    expect(() => ok().setDuration(1.5).toJSON()).toThrow(HauzValidationError)
    expect(ok().setDuration(50400).toJSON().ends_at).toBe(50400)
  })
})

describe("PostBuilder e resolvePostOptions", () => {
  test("encadeia opções", () => {
    const b = new PostBuilder().setTitle("t").setContent("c").addImage("p1").addImage("p2").setCommunity("sala", 7).setParent("9")
    expect(b.toJSON()).toEqual({ title: "t", content: "c", images: ["p1", "p2"], community: "sala", channelId: 7, parentId: "9" })
    expect(b.toJSON()).not.toBe(b.options)
    const poll = new PollBuilder().setTitle("t").setOptions("a", "b")
    expect(new PostBuilder().setPoll(poll).toJSON().poll).toBe(poll)
  })
  test("resolvePostOptions", () => {
    expect(resolvePostOptions("oi")).toEqual({ content: "oi" })
    expect(resolvePostOptions(new PostBuilder().setContent("x"))).toEqual({ content: "x" })
    const o = { content: "y" }
    expect(resolvePostOptions(o)).toBe(o)
  })
})

describe("buildFragments", () => {
  test("content, images e poll", () => {
    const f = buildFragments({ content: "oi", images: ["a"], poll: { title: "t", options: ["1", "2"] } })
    expect(f).toEqual([
      { type: "TEXT", content: "oi" },
      { type: "IMAGE", pid: "a" },
      { type: "POLL", title: "t", options: ["1", "2"], ends_at: 1440 },
    ])
    expect(buildFragments({ poll: new PollBuilder().setTitle("t").setOptions("1", "2") })).toHaveLength(1)
    expect(buildFragments({})).toEqual([])
  })
  test("data manual substitui o resto e é validada", () => {
    expect(buildFragments({ data: [{ type: "TEXT", content: "a" }], content: "ignorado" })).toEqual([{ type: "TEXT", content: "a" }])
    expect(() => buildFragments({ data: [{ type: "IMAGE", pid: "" }] })).toThrow(/pid/)
    expect(() => buildFragments({ data: [{ type: "POLL", title: "", options: ["a", "b"], ends_at: 5 }] })).toThrow(HauzValidationError)
    expect(() => buildFragments({ data: [{ type: "NOPE" } as any] })).toThrow(/NOPE/)
  })
  test("limite de 5000 caracteres no total", () => {
    expect(() => buildFragments({ content: "x".repeat(5000) })).not.toThrow()
    expect(() => buildFragments({ content: "x".repeat(5001) })).toThrow(/5001/)
    expect(() => buildFragments({ data: [{ type: "TEXT", content: "x".repeat(3000) }, { type: "TEXT", content: "x".repeat(2001) }] })).toThrow(HauzValidationError)
  })
  test("checkPostTitle", () => {
    expect(() => checkPostTitle(undefined)).not.toThrow()
    expect(() => checkPostTitle("x".repeat(300))).not.toThrow()
    expect(() => checkPostTitle("x".repeat(301))).toThrow(HauzValidationError)
  })
})

describe("EventBuilder, toISO e RulesBuilder", () => {
  test("EventBuilder", () => {
    const d = new Date("2027-01-15T22:00:00Z")
    const e = new EventBuilder().setTitle("t").setContent("c").setStartsAt(d).setLocation("l").setChannel(5)
    expect(e.toJSON()).toEqual({ title: "t", content: "c", startsAt: d, location: "l", channelId: 5 })
  })
  test("toISO", () => {
    expect(toISO("2027-01-15T22:00:00Z")).toBe("2027-01-15T22:00:00.000Z")
    expect(toISO(new Date(0))).toBe("1970-01-01T00:00:00.000Z")
    expect(() => toISO("lixo", "quando")).toThrow(/quando/)
  })
  test("RulesBuilder", () => {
    const r = new RulesBuilder().addRule("A", "d").addRule("B").addRule({ title: "C", subrules: [{ title: "C1" }] })
    expect(r.toJSON()).toEqual([{ title: "A", description: "d" }, { title: "B" }, { title: "C", subrules: [{ title: "C1" }] }])
    const out = r.toJSON()
    out[0]!.title = "mudou"
    expect(r.rules[0]!.title).toBe("A")
  })
})
