import { expect, test } from "bun:test";
import { scripted } from "../examples/agents";
import { change, Session, type Happened, type Saved, type Step } from "../src/index";
import { apps, echo, small, tick } from "./kit";

test("a button starts a flow and the flow changes the page", async () => {
  const s = new Session(small({ think: { do: "ask", agent: "A", task: "{{box}}!", next: ["show"] }, show: { do: "write", to: "line", value: "{{think}}" } }), { agents: echo });
  expect((await s.press("go")).results).toEqual({ think: "a!", show: "a!" });
  expect(s.values.line).toBe("a!");
});

test("a step can read any earlier step, not only the last one", async () => {
  const s = new Session(small({ one: { do: "ask", agent: "A", task: "1", next: ["w"] }, w: { do: "write", to: "line", value: "x", next: ["two"] }, two: { do: "ask", agent: "A", task: "{{one}}{{line}}{{box}}" } }), { agents: echo });
  expect((await s.press("go")).results.two).toBe("1xa");
});

test("steps side by side run at once, and the step after them waits for both", async () => {
  const seen: string[] = [], s = new Session(small({ a: { do: "wait", seconds: 0.03, next: ["c"] }, b: { do: "wait", seconds: 0.01, next: ["c"] }, c: { do: "write", to: "line", value: "done" } }, ["a", "b"]), { on: (h) => { if (h.type === "began" || h.type === "ended") seen.push(`${h.type} ${h.step}`); } });
  await s.press("go");
  expect(seen).toEqual(["began a", "began b", "ended b", "ended a", "began c", "ended c"]);
});

test("an if takes one side, and a step after both sides still runs once", async () => {
  const steps: Record<string, Step> = { t: { do: "if", value: "{{box}}", is: " A ", next: ["y"], else: ["n"] }, y: { do: "set", name: "count", add: 1, next: ["end"] }, n: { do: "set", name: "count", add: 10, next: ["end"] }, end: { do: "write", to: "line", value: "{{count}}" } };
  const s = new Session(small(steps, ["t"], { count: 0 }));
  await s.press("go"); expect(s.values.line).toBe(1);
  s.type("box", "b"); await s.press("go"); expect(s.values.line).toBe(11);
});

test("wait waits", async () => {
  const at = performance.now(); await new Session(small({ w: { do: "wait", seconds: 0.05 } })).press("go");
  expect(performance.now() - at).toBeGreaterThan(45);
});

test("a failure stops what depends on it and nothing else", async () => {
  const s = new Session(small({ bad: { do: "ask", agent: "A", task: "x", next: ["after"] }, after: { do: "write", to: "line", value: "never" }, good: { do: "write", to: "box", value: "fine" } }, ["bad", "good"]), { agents: () => { throw new Error("No."); } });
  const r = await s.press("go");
  expect(r.failed).toEqual({ bad: "No." }); expect(s.values).toMatchObject({ box: "fine", line: "" });
});

test("a write to something that is gone says so", async () => {
  const r = await new Session(apps.postcards, { agents: scripted() }).press("send");
  expect(r.failed.post).toContain('nothing called "message"');
});

test("pressing twice runs the flow once", async () => {
  let n = 0; const s = new Session(small({ a: { do: "ask", agent: "A", task: "" } }), { agents: async () => { await tick(); return ++n; } });
  await Promise.all([s.press("go"), s.press("go")]); expect(n).toBe(1);
});

test("a flow stops for the person and the same run goes on with the answer", async () => {
  const s = new Session(apps.monsters, { agents: scripted(() => 0) }), run = s.press("knock");
  await tick();
  expect(s.waiting).toEqual([{ flow: "meet", step: "supper", element: "table", question: "Grumblewick is hungry. What do you have?", options: ["Moths", "Old soup", "One sock"] }]);
  expect(s.values.who).toBe("Grumblewick"); expect(s.values.news).toBe("");
  s.answer("table", "Moths");
  expect((await run).results.supper).toBe("Moths");
  expect(s.values.news).toBe("Grumblewick ate the moths and is now slightly fluffier.");
  expect(() => s.answer("table", "Moths")).toThrow("Nothing is being asked");
});

test("two flows can wait at once, and a question keeps every earlier result", async () => {
  const app = small({ a: { do: "question", to: "slot", question: "One?", next: ["b"] }, b: { do: "question", to: "slot", question: "{{a}}, two?", next: ["w"] }, w: { do: "write", to: "line", value: "{{a}} {{b}}" } });
  app.flows.g = { start: ["q"], steps: { q: { do: "question", to: "slot", question: "Other?" } } };
  const s = new Session(app), f = s.press("go"), g = s.run("g"); await tick();
  expect(s.waiting.map((w) => w.question)).toEqual(["One?", "Other?"]);
  s.answer("slot", "1"); await tick(); s.answer("slot", "o"); expect((await g).results.q).toBe("o");
  await tick(); expect(s.waiting[0].question).toBe("1, two?"); s.answer("slot", "2"); await f; expect(s.values.line).toBe("1 2");
});

/* Close the app after every single thing that happens, open it again from what
   was saved, and see that it ends in the same place without repeating a step. */
test("a run survives being closed at any moment", async () => {
  const steps: Record<string, Step> = { n: { do: "set", name: "count", add: 1, next: ["ask", "w"] }, w: { do: "write", to: "line", value: "{{count}}" }, ask: { do: "question", to: "slot", question: "{{count}}?", next: ["m"] }, m: { do: "set", name: "count", add: 1, next: ["end"] }, end: { do: "write", to: "box", value: "{{ask}} {{count}}" } };
  const app = small(steps, ["n"], { count: 0 }), places: Saved[] = [];
  const s: Session = new Session(app, { on: (h) => { places.push(JSON.parse(JSON.stringify(s.save()))); if (h.type === "waiting") queueMicrotask(() => s.answer("slot", "yes")); } });
  await s.press("go");
  expect(places.length).toBeGreaterThan(12);
  for (const saved of places) {
    const t: Session = new Session(app, { saved, on: (h) => { if (h.type === "waiting") queueMicrotask(() => t.answer("slot", "yes")); } });
    await Promise.all(t.resume());
    expect(t.values).toEqual(s.values);
  }
});

test("a run keeps the flow it began with, and the page can change around it", async () => {
  const s = new Session(small({ q: { do: "question", to: "slot", question: "?", next: ["w"] }, w: { do: "write", to: "line", value: "old {{q}}" } })), run = s.press("go"); await tick();
  s.change(change(s.app, "f", "w", { value: "new" } as Partial<Step>)); s.answer("slot", "1"); await run; expect(s.values.line).toBe("old 1");
  const again = s.press("go"); await tick(); s.change({ ...s.app, page: s.app.page.filter((e) => e.id !== "slot") });
  expect((await again).failed.q).toContain("taken off the page");
});

test("stop ends a flow that is waiting", async () => {
  const s = new Session(small({ q: { do: "question", to: "slot", question: "?" } })), run = s.press("go"); await tick(); s.stop();
  expect((await run).failed.q).toBe("Stopped."); expect(s.waiting).toEqual([]);
});

test("a listener can hold the flow", async () => {
  let go = () => {}; const seen: Happened["type"][] = [];
  const s = new Session(small({ w: { do: "write", to: "line", value: "x" } }), { on: (h) => { seen.push(h.type); if (h.type === "passed") return new Promise<void>((r) => { go = r; }); } }), run = s.press("go");
  await tick(); expect(s.values.line).toBe(""); go(); await run; expect(s.values.line).toBe("x");
});

test("soup is counted, and an appeal changes the button that was pressed", async () => {
  const s = new Session(apps.soup, { agents: scripted(() => 0) });
  await s.press("ask"); expect(s.values).toMatchObject({ bowl: "Soup", tally: 1 });
  s.type("thing", "a sandwich"); await s.press("ask"); expect(s.values).toMatchObject({ bowl: "Not soup", tally: 1 });
  await s.press("appeal"); expect(s.values).toMatchObject({ bowl: "Soup", appeal: "Appeal the appeal" });
});
