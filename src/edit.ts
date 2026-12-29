/* Changes to an app. Each takes an app and returns a new one, so undo is only a
   matter of keeping the old ones. */
import { circle, element, names, out, starter, touches } from "./flow";
import type { App, Element, ElementType, Flow, Join, Step, StepType } from "./types";

const withFlow = (app: App, id: string, f: (flow: Flow) => Flow): App => ({ ...app, flows: { ...app.flows, [id]: f(app.flows[id]) } });
const taken = (app: App) => new Set([...app.page.map((e) => e.id), ...Object.keys(app.state ?? {}), ...Object.keys(app.flows), ...Object.values(app.flows).flatMap((f) => Object.keys(f.steps))]);
/** A name nothing else has: `text`, then `text-2`. */
export function free(app: App, want: string): string {
  const used = taken(app); let id = want;
  for (let n = 2; used.has(id); n++) id = `${want}-${n}`;
  return id;
}

/* The page */
const FRESH: Record<ElementType, Omit<Element, "id" | "type">> = {
  heading: { value: "A heading" }, text: { value: "Some words" }, input: { value: "", label: "Type here" }, button: { value: "Press me" },
  choice: { value: "One", label: "Choose", options: ["One", "Two", "Three"] }, picture: { value: "Bramble", of: "monster" }, tally: { value: 0, label: "So far" }, question: { value: "" },
};
/** Adds an element below another, or at the end. A new button comes with an empty flow. */
export function addElement(app: App, type: ElementType, below?: string): { app: App; id: string } {
  const id = free(app, type), at = app.page.findIndex((e) => e.id === below), page = [...app.page], made: Element = { id, type, ...FRESH[type] };
  let flows = app.flows;
  if (type === "button") { made.press = free({ ...app, page: [...page, made] }, "flow"); flows = { ...flows, [made.press]: { start: [], steps: {} } }; }
  page.splice(at < 0 ? page.length : at + 1, 0, made);
  return { app: { ...app, page, flows }, id };
}
/** Moves an element to a place in the list, counted without the element itself. */
export function moveElement(app: App, id: string, to: number): App {
  const e = element(app, id); if (!e) return app;
  const page = app.page.filter((x) => x !== e); page.splice(Math.max(0, Math.min(page.length, to)), 0, e);
  return { ...app, page };
}
export const changeElement = (app: App, id: string, to: Partial<Omit<Element, "id">>): App => ({ ...app, page: app.page.map((e) => (e.id === id ? { ...e, ...to } : e)) });
/** Takes an element off the page. A flow that writes to it is left as it is, and
    `check` will point at it. A flow that only this button started goes with it. */
export function removeElement(app: App, id: string): App {
  const e = element(app, id), page = app.page.filter((x) => x.id !== id), flows = { ...app.flows };
  if (e?.press && !page.some((x) => x.press === e.press)) delete flows[e.press];
  return { ...app, page, flows };
}

/* The flow */
export const change = (app: App, flow: string, step: string, to: Partial<Step>): App => withFlow(app, flow, (f) => ({ ...f, steps: { ...f.steps, [step]: { ...f.steps[step], ...to } as Step } }));

const add = (list: string[] | undefined, id: string) => [...new Set([...(list ?? []), id])], drop = (list: string[] | undefined, id: string) => (list ?? []).filter((x) => x !== id);
const edit = (f: Flow, { from, to, side }: Join, how: typeof add): Flow => {
  if (!from) return { ...f, start: how(f.start, to) };
  const s = f.steps[from]; if (!s) return f;
  return { ...f, steps: { ...f.steps, [from]: s.do === "if" && side === "no" ? { ...s, else: how(s.else, to) } : { ...s, next: how(s.next, to) } } };
};
export const join = (app: App, flow: string, j: Join): App => withFlow(app, flow, (f) => edit(f, j, add));
export const cut = (app: App, flow: string, j: Join): App => withFlow(app, flow, (f) => edit(f, j, drop));
/** Whether a join would make the flow lead back to itself. */
export const joinsCircle = (app: App, flow: string, j: Join) => j.from === j.to || circle(join(app, flow, j).flows[flow]) !== undefined;

const START: Record<StepType, (app: App, from: string) => { id: string; step: Step }> = {
  ask: (_, from) => ({ id: "answer", step: { do: "ask", agent: "Poet", task: from ? `Write two lines about {{${from}}}.` : "Write two lines about the sea." } }),
  if: (_, from) => ({ id: "test", step: { do: "if", value: from ? `{{${from}}}` : "", is: "yes" } }),
  set: (app) => ({ id: "count", step: { do: "set", name: Object.keys(app.state ?? {})[0], add: 1 } }),
  wait: () => ({ id: "pause", step: { do: "wait", seconds: 1 } }),
  question: (app, from) => ({ id: "reply", step: { do: "question", to: app.page.find((e) => e.type === "question")?.id ?? "", question: from ? `What do you make of {{${from}}}?` : "What next?" } }),
  write: (app, from) => ({ id: "show", step: { do: "write", to: app.page.findLast((e) => e.type === "text" || e.type === "heading")?.id ?? "", value: from ? `{{${from}}}` : "Hello" } }),
};
/** The nearest name with something to say: the step before, or what is typed on the page. */
function nearest(app: App, flow: string, from: string): string {
  const s = app.flows[flow].steps[from];
  if (s?.do === "ask" || s?.do === "set" || s?.do === "question") return from;
  if (s?.do === "write" || s?.do === "if") return names(s.value)[0] ?? "";
  if (s) return "";
  return app.page.find((e) => e.type === "input" || e.type === "choice")?.id ?? "";
}
/** Adds a step after another one. Leave `after` out for a step that is not joined
    to anything, or give a join to put the step in the middle of it. */
export function addStep(app: App, flow: string, type: StepType, after?: Join | Omit<Join, "to">): { app: App; id: string } {
  if (type === "set" && !Object.keys(app.state ?? {}).length) app = { ...app, state: { [free(app, "total")]: 0 } };
  if (type === "question" && !app.page.some((e) => e.type === "question")) app = addElement(app, "question", Object.values(app.flows[flow].steps).map(touches).findLast((x) => x && element(app, x)) ?? starter(app, flow)?.id).app;
  const made = START[type](app, after ? nearest(app, flow, after.from) : ""), id = free(app, made.id);
  let next = withFlow(app, flow, (f) => ({ ...f, steps: { ...f.steps, [id]: made.step } }));
  if (after) {
    const middle = "to" in after ? after : undefined;
    if (middle) next = join(cut(next, flow, middle), flow, { from: id, to: middle.to });
    next = join(next, flow, { ...after, to: id });
  }
  return { app: next, id };
}
/** Takes a step out and joins what led to it to what it led to. */
export function removeStep(app: App, flow: string, id: string): App {
  const f = app.flows[flow], after = out(f, id).filter((j) => j.side !== "no").map((j) => j.to), swap = (list?: string[]) => list && [...new Set(list.flatMap((x) => (x === id ? after : [x])))];
  const steps = Object.fromEntries(Object.entries(f.steps).filter(([k]) => k !== id).map(([k, s]) => [k, { ...s, ...(s.next && { next: swap(s.next) }), ...(s.do === "if" && s.else && { else: swap(s.else) }) } as Step]));
  return withFlow(app, flow, () => ({ start: swap(f.start)!, steps }));
}
/** Leads a step to an element. A step that already writes or asks there is turned
    to the new element. Any other step gets a new step after it that writes its result. */
export function pointAt(app: App, flow: string, from: Omit<Join, "to">, to: string): { app: App; id: string } {
  const step = app.flows[flow].steps[from.from];
  if (step && touches(step) !== undefined && (step.do === "write" || element(app, to)?.type === "question")) return { app: change(app, flow, from.from, { to } as Partial<Step>), id: from.from };
  const made = addStep(app, flow, "write", from);
  return { app: change(made.app, flow, made.id, { to } as Partial<Step>), id: made.id };
}

/** Gives an element, a value in the state or a step another name everywhere it is used. */
export function rename(app: App, from: string, to: string): App {
  if (from === to || !/^[a-z][a-z0-9-]*$/i.test(to) || taken(app).has(to)) return app;
  const id = (x: string) => (x === from ? to : x), text = (t: string) => t.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (all, n) => (n === from ? `{{${to}}}` : all));
  const step = (s: Step): Step => {
    const n = { ...s } as Step;
    if (n.next) n.next = n.next.map(id);
    if (n.do === "ask") n.task = text(n.task);
    if (n.do === "if") { n.value = text(n.value); n.is = text(n.is); if (n.else) n.else = n.else.map(id); }
    if (n.do === "set") { n.name = id(n.name); if (n.value !== undefined) n.value = text(n.value); }
    if (n.do === "question") { n.to = id(n.to); n.question = text(n.question); }
    if (n.do === "write") { n.to = id(n.to); n.value = text(n.value); }
    return n;
  };
  return {
    ...app, ...(app.state && { state: Object.fromEntries(Object.entries(app.state).map(([k, v]) => [id(k), v])) }), page: app.page.map((e) => ({ ...e, id: id(e.id) })),
    flows: Object.fromEntries(Object.entries(app.flows).map(([k, f]) => [k, { start: f.start.map(id), steps: Object.fromEntries(Object.entries(f.steps).map(([n, s]) => [id(n), step(s)])) }])),
  };
}

/** What a flow is called on screen: the words on its button. */
export const flowName = (app: App, flow: string) => String(starter(app, flow)?.value ?? flow);

/* Undo. `group` joins changes made one after another, such as typing. */
export type History<T> = { past: T[]; now: T; future: T[]; group?: string };
export const history = <T>(now: T): History<T> => ({ past: [], now, future: [] });
export const push = <T>(h: History<T>, now: T, group?: string): History<T> => (now === h.now ? h : { past: group && group === h.group ? h.past : [...h.past.slice(-99), h.now], now, future: [], group });
export const undo = <T>(h: History<T>): History<T> => (h.past.length ? { past: h.past.slice(0, -1), now: h.past.at(-1)!, future: [h.now, ...h.future] } : h);
export const redo = <T>(h: History<T>): History<T> => (h.future.length ? { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1) } : h);
