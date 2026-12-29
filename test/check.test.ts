import { expect, test } from "bun:test";
import { ABOUT } from "../examples/agents";
import { check, fixes, read, type App, type Step } from "../src/index";
import { apps, small } from "./kit";
const w: Step = { do: "write", to: "line", value: "x" }, codes = (a: App, agents?: string[]) => check(a, agents).map((p) => p.code);

test("two examples are sound and the third is broken in one place", () => {
  expect(check(apps.monsters, Object.keys(ABOUT))).toEqual([]); expect(check(apps.soup, Object.keys(ABOUT))).toEqual([]);
  const [p, ...rest] = check(apps.postcards); expect(rest).toEqual([]);
  expect(p).toMatchObject({ code: "gone", step: "post", name: "message" });
  const [fix] = fixes(apps.postcards, p); expect(fix.say).toBe('Write to "back"'); expect(check(fix.app)).toEqual([]);
});
test("a step that nothing leads to", () => {
  const a = small({ w, lost: { do: "wait", seconds: 1 } }), [p] = check(a);
  expect(p).toMatchObject({ code: "unreached", step: "lost" }); expect(check(fixes(a, p)[0].app)).toEqual([]);
});
test("a value read before it exists", () => {
  const a = small({ first: { ...w, value: "{{late}}" }, late: { do: "ask", agent: "A", task: "x", next: ["w"] }, w }, ["first", "late"]), [p] = check(a);
  expect(p).toMatchObject({ code: "early", step: "first", name: "late" }); expect(check(fixes(a, p)[0].app)).toEqual([]);
});
test("a value that exists on only one side of an if", () => {
  const steps: Record<string, Step> = { t: { do: "if", value: "a", is: "a", next: ["y"], else: ["w"] }, y: { do: "ask", agent: "A", task: "x", next: ["w"] }, w: { ...w, value: "{{y}}" } };
  expect(check(small(steps))[0].say).toContain("does not run on every way");
});
test("circles, missing names, missing agents, missing steps and silent flows", () => {
  expect(codes(small({ a: { ...w, next: ["b"] }, b: { ...w, next: ["a"] } }))).toEqual(["circle"]);
  expect(codes(small({ w: { ...w, value: "{{nope}}" } }))).toEqual(["unknown"]);
  expect(codes(small({ a: { do: "ask", agent: "Nobody", task: "", next: ["w"] }, w }), ["Judge"])).toEqual(["agent"]);
  expect(codes(small({ w: { ...w, next: ["nope"] } }))).toEqual(["gone"]);
  expect(codes(small({ a: { do: "wait", seconds: 1 } }))).toEqual(["silent"]);
  expect(codes(small({ line: w }))).toContain("name");
  expect(codes(small({ q: { do: "question", to: "line", question: "?" } }))).toEqual(["gone"]);
});
test("read says where the JSON is wrong", () => {
  expect(() => read({ name: "x", page: [{ id: "a", type: "sofa", value: "" }], flows: {} })).toThrow("page[0].type has to be one of");
  expect(() => read({ name: "x", page: [], flows: { f: { start: [], steps: { a: { do: "ask", agent: "A" } } } } })).toThrow("flows.f.steps.a.task has to be text");
  expect(() => read([])).toThrow("The app has to be an object");
});
