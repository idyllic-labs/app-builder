/* Finds what is wrong with an app before anybody presses a button. */
import { addElement, change, join, joinsCircle } from "./edit";
import { circle, element, joins, out, reached, reads, starter, touches, wouldRun } from "./flow";
import { ELEMENTS, STEPS, type App, type Element, type Step } from "./types";

export type Problem = {
  code: "name" | "flow" | "gone" | "unreached" | "unknown" | "early" | "circle" | "agent" | "silent" | "unused";
  /** One sentence for a person. */
  say: string;
  flow?: string; step?: string; element?: string;
  /** The name that was wanted and is not there, or not there yet. */
  name?: string;
};

const an = (type: string) => `${/^[aeiou]/.test(type) ? "an" : "a"} ${type}`;

/** `agents` are the names of the agents that will be there, if you know them. */
export function check(app: App, agents?: string[]): Problem[] {
  const found: Problem[] = [], owner = new Map<string, string>();
  const claim = (id: string, what: string, at: Partial<Problem>) => {
    if (!/^[a-z][a-z0-9-]*$/i.test(id)) found.push({ code: "name", say: `"${id}" is not a name a flow can use. Begin with a letter, and use letters, numbers and hyphens.`, ...at });
    else if (owner.has(id)) found.push({ code: "name", say: `There is already ${owner.get(id)} called "${id}".`, ...at });
    else owner.set(id, what);
  };
  for (const e of app.page) claim(e.id, an(e.type), { element: e.id });
  for (const id of Object.keys(app.state ?? {})) claim(id, "a value in the state", { name: id });
  for (const e of app.page) if (e.press && !app.flows[e.press]) found.push({ code: "flow", say: `The button "${e.value}" starts "${e.press}", and there is no such flow.`, element: e.id, name: e.press });

  for (const [id, flow] of Object.entries(app.flows)) {
    const at = (step: string, code: Problem["code"], say: string, name?: string) => found.push({ code, say, flow: id, step, name }), kept = [...owner.keys()];
    if (!starter(app, id)) found.push({ code: "unused", say: `No button starts "${id}".`, flow: id });
    for (const step of Object.keys(flow.steps)) if (kept.includes(step)) at(step, "name", `There is already ${owner.get(step)} called "${step}".`);
    for (const from of ["", ...Object.keys(flow.steps)]) for (const j of out(flow, from)) if (!(j.to in flow.steps)) found.push({ code: "gone", say: `${from ? `"${from}"` : "The start"} leads to "${j.to}", and there is no such step.`, flow: id, step: from || undefined, name: j.to });
    const round = circle(flow);
    if (round) { at(round, "circle", `"${round}" leads back to itself, so the flow would never end.`); continue; }

    const seen = reached(flow);
    for (const [name, step] of Object.entries(flow.steps)) {
      if (!seen.has(name)) at(name, "unreached", `Nothing leads to "${name}", so it never runs.`);
      const to = touches(step), on = to === undefined ? undefined : element(app, to);
      if (to !== undefined && !on) at(name, "gone", `"${name}" ${step.do === "write" ? "writes to" : "asks in"} "${to}", and there is nothing called that on the page.`, to);
      if (step.do === "question" && on && on.type !== "question") at(name, "gone", `"${name}" asks in "${to}", which is ${an(on.type)}. It needs a question element.`, to);
      if (step.do === "set" && !(step.name in (app.state ?? {}))) at(name, "gone", `"${name}" changes "${step.name}", and the state has no such value.`, step.name);
      if (step.do === "ask" && agents && !agents.includes(step.agent)) at(name, "agent", `There is no agent called "${step.agent}".`, step.agent);
      for (const r of reads(step)) if (!owner.has(r) && !(r in flow.steps)) at(name, "unknown", `"${name}" reads "${r}", and nothing is called that.`, r);
    }
    for (const [name, read] of early(app, id)) at(name, "early", `"${name}" reads "${read}" before "${read}" has run.`, read);
    for (const [name, read] of sometimes(app, id)) at(name, "early", `"${name}" reads "${read}", which does not run on every way through the flow.`, read);
    if (seen.size && ![...seen].some((s) => touches(flow.steps[s]) !== undefined)) found.push({ code: "silent", say: `"${id}" never writes to the page, so nobody will see what it did.`, flow: id });
    if (!flow.start.length) found.push({ code: "silent", say: `"${id}" has no first step, so pressing its button does nothing.`, flow: id });
  }
  return found;
}

/* Which steps read another step's result, among those that can run. */
function stepReads(app: App, id: string) {
  const flow = app.flows[id], seen = reached(flow);
  return [...seen].flatMap((s) => reads(flow.steps[s]).filter((r) => r in flow.steps && !element(app, r)).map((r) => [s, r] as [string, string]));
}
/** Every step that leads to this one, directly or not. */
export function before(app: App, id: string, step: string): Set<string> {
  const all = joins(app.flows[id]), seen = new Set<string>(), todo = [step];
  while (todo.length) { const to = todo.pop()!; for (const j of all) if (j.to === to && j.from && !seen.has(j.from)) { seen.add(j.from); todo.push(j.from); } }
  return seen;
}
const early = (app: App, id: string) => stepReads(app, id).filter(([s, r]) => !before(app, id, s).has(r));
/* Tries both answers of every `if`, up to eight of them. */
function sometimes(app: App, id: string) {
  const flow = app.flows[id], ifs = [...reached(flow)].filter((s) => flow.steps[s].do === "if"), pairs = stepReads(app, id).filter(([s, r]) => before(app, id, s).has(r));
  if (!ifs.length || ifs.length > 8) return [];
  const ways = Array.from({ length: 2 ** ifs.length }, (_, n) => wouldRun(flow, new Set(ifs.filter((_, i) => n & (1 << i)))));
  return pairs.filter(([s, r]) => ways.some((ran) => ran.has(s) && !ran.has(r)));
}

/** Ways to put a problem right, the likeliest first. Each is a whole new app. */
export function fixes(app: App, p: Problem): { say: string; app: App }[] {
  const flow = p.flow ? app.flows[p.flow] : undefined, step = p.step ? flow?.steps[p.step] : undefined;
  if (p.code === "gone" && step?.do === "question") {
    const there = app.page.find((e) => e.type === "question");
    if (there) return [{ say: `Ask in "${there.id}"`, app: change(app, p.flow!, p.step!, { to: there.id } as Partial<Step>) }];
    const made = addElement(app, "question");
    return [{ say: "Put a question on the page", app: change(made.app, p.flow!, p.step!, { to: made.id } as Partial<Step>) }];
  }
  if (p.code === "gone" && step?.do === "write" && p.name === step.to) {
    const written = new Set(Object.values(flow!.steps).map(touches));
    const rank = (e: Element) => (written.has(e.id) ? 4 : 0) + (e.type === "text" ? 0 : e.type === "heading" ? 1 : 2);
    return app.page.filter((e) => !["button", "question"].includes(e.type) && !written.has(e.id)).sort((a, b) => rank(a) - rank(b)).slice(0, 1).map((e) => ({ say: `Write to "${e.id}"`, app: change(app, p.flow!, p.step!, { to: e.id } as Partial<Step>) }));
  }
  if (p.code === "unreached") {
    const seen = [...reached(flow!)], from = reads(step!).find((r) => seen.includes(r)) ?? seen.filter((s) => flow!.steps[s].do !== "write" && flow!.steps[s].do !== "if").at(-1) ?? "";
    return [{ say: from ? `Join it after "${from}"` : "Join it to the start", app: join(app, p.flow!, { from, to: p.step! }) }];
  }
  if (p.code === "early" && p.name && !joinsCircle(app, p.flow!, { from: p.name, to: p.step! }) && !before(app, p.flow!, p.step!).has(p.name)) return [{ say: `Join "${p.name}" to "${p.step}"`, app: join(app, p.flow!, { from: p.name, to: p.step! }) }];
  return [];
}

/** Reads an app from JSON, or says where the JSON is not an app. `check` is for
    everything that can be said once it has the right shape. */
export function read(json: unknown): App {
  const no = (where: string, want: string): never => { throw new Error(`${where} has to be ${want}.`); };
  const obj = (v: unknown, where: string) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : no(where, "an object"));
  const str = (v: unknown, where: string) => (typeof v === "string" ? v : no(where, "text"));
  const list = (v: unknown, where: string) => (Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : no(where, "a list of names"));
  const val = (v: unknown, where: string) => (typeof v === "string" || (typeof v === "number" && Number.isFinite(v)) ? v : no(where, "text or a number"));
  const app = obj(typeof json === "string" ? JSON.parse(json) : json, "The app");
  str(app.name, "name");
  if (app.state !== undefined) for (const [k, v] of Object.entries(obj(app.state, "state"))) val(v, `state.${k}`);
  if (!Array.isArray(app.page)) no("page", "a list of elements");
  (app.page as unknown[]).forEach((x, i) => {
    const w = `page[${i}]`, e = obj(x, w);
    str(e.id, `${w}.id`); val(e.value, `${w}.value`);
    if (!ELEMENTS.includes(e.type as never)) no(`${w}.type`, `one of ${ELEMENTS.join(", ")}`);
    for (const k of ["label", "of", "press"]) if (e[k] !== undefined) str(e[k], `${w}.${k}`);
    if (e.options !== undefined || e.type === "choice") list(e.options, `${w}.options`);
  });
  for (const [id, x] of Object.entries(obj(app.flows, "flows"))) {
    const f = obj(x, `flows.${id}`); list(f.start, `flows.${id}.start`);
    for (const [name, y] of Object.entries(obj(f.steps, `flows.${id}.steps`))) {
      const w = `flows.${id}.steps.${name}`, s = obj(y, w), kind = s.do as Step["do"];
      if (!STEPS.includes(kind)) no(`${w}.do`, `one of ${STEPS.join(", ")}`);
      for (const k of { ask: ["agent", "task"], if: ["value", "is"], set: ["name"], wait: [], question: ["to", "question"], write: ["to", "value"] }[kind]) str(s[k], `${w}.${k}`);
      if (kind === "wait" && !(typeof s.seconds === "number" && s.seconds >= 0)) no(`${w}.seconds`, "a number");
      if (kind === "set" && !(typeof s.add === "number" || typeof s.value === "string")) no(w, "given either add or value");
      if (kind === "question" && s.options !== undefined) list(s.options, `${w}.options`);
      for (const k of ["next", "else"]) if (s[k] !== undefined) list(s[k], `${w}.${k}`);
    }
  }
  return app as unknown as App;
}
