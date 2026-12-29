import { expect, test } from "bun:test";
import { addElement, addStep, check, cut, history, join, joinsCircle, moveElement, pointAt, push, redo, removeElement, removeStep, rename, undo, STEPS, ELEMENTS, type Step } from "../src/index";
import { apps, small } from "./kit";
const w: Step = { do: "write", to: "line", value: "x" };

test("every kind of step can be added after another and leaves a sound app", () => {
  for (const type of STEPS) { const { app, id } = addStep(apps.monsters, "meet", type, { from: "name" }); expect(app.flows.meet.steps.name.next).toContain(id); expect(check(app)).toEqual([]); }
});
test("a step can be put into a join, and taken out again", () => {
  const { app, id } = addStep(small({ w }), "f", "wait", { from: "", to: "w" });
  expect(app.flows.f.start).toEqual([id]); expect(app.flows.f.steps[id].next).toEqual(["w"]);
  expect(removeStep(app, "f", id).flows.f).toEqual(small({ w }).flows.f);
});
test("every kind of element can be added below another", () => {
  for (const type of ELEMENTS) { const { app, id } = addElement(apps.soup, type, "title"); expect(app.page[1].id).toBe(id); }
  const { app } = addElement(small({ w }), "button"); expect(check(app).map((p) => p.code)).toEqual(["silent"]);
});
test("moving counts places without the element itself", () => {
  const ids = (a: typeof apps.soup) => a.page.map((e) => e.id).slice(0, 3);
  expect(ids(moveElement(apps.soup, "title", 1))).toEqual(["thing", "title", "ask"]); expect(ids(moveElement(apps.soup, "ask", 0))).toEqual(["ask", "title", "thing"]);
});
test("a wire can be led to an element", () => {
  expect(pointAt(apps.postcards, "write", { from: "post" }, "back").app.flows.write.steps.post).toMatchObject({ to: "back" });
  const { app, id } = pointAt(apps.monsters, "meet", { from: "feed" }, "title"); expect(app.flows.meet.steps[id]).toMatchObject({ do: "write", to: "title", value: "{{feed}}" });
});
test("a removed element is noticed, and its own flow goes with a button", () => {
  expect(check(removeElement(apps.monsters, "who")).map((p) => p.step)).toEqual(["greet"]);
  expect(Object.keys(removeElement(apps.soup, "appeal").flows)).toEqual(["rule"]);
});
test("renaming follows a name everywhere", () => {
  for (const [from, to] of [["name", "called"], ["home", "lair"], ["who", "sign"], ["supper", "meal"]]) { const app = rename(apps.monsters, from, to); expect(check(app)).toEqual([]); expect(JSON.stringify(app)).toContain(`{{${to === "sign" ? "name" : to}}}`); }
  expect(check(rename(apps.soup, "soups", "bowls"))).toEqual([]);
  expect(rename(apps.soup, "soups", "judge")).toBe(apps.soup); expect(rename(apps.soup, "soups", "no good")).toBe(apps.soup);
});
test("joins, cuts and circles", () => {
  const a = small({ w, b: w }), j = { from: "w", to: "b" }; expect(cut(join(a, "f", j), "f", j).flows.f.steps.w.next).toEqual([]);
  expect(joinsCircle(join(a, "f", j), "f", { from: "b", to: "w" })).toBe(true); expect(joinsCircle(a, "f", j)).toBe(false);
});
test("undo and redo, with typing as one change", () => {
  let h = history(0); h = push(h, 1); h = push(h, 2, "t"); h = push(h, 3, "t"); h = undo(h); expect(h.now).toBe(1); expect(undo(undo(h)).now).toBe(0); expect(redo(h).now).toBe(3);
});
