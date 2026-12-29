/* What can be worked out about a flow without running it. */
import type { App, Flow, Join, Step, Value } from "./types";

const NAME_IN_TEXT = /\{\{\s*([^{}]+?)\s*\}\}/g;
const texts = (s: Step): string[] => (s.do === "ask" ? [s.task] : s.do === "if" ? [s.value, s.is] : s.do === "write" || s.do === "set" ? [s.value ?? ""] : s.do === "question" ? [s.question] : []);

/** The names that a text mentions, each once. */
export const names = (text: string): string[] => [...new Set([...text.matchAll(NAME_IN_TEXT)].map((m) => m[1]))];
/** The names that a step reads. */
export const reads = (step: Step): string[] => [...new Set(texts(step).flatMap(names))];

/** Puts values where their names are. A text that is only one name gives the
    value itself, so a number stays a number. */
export function fill(text: string, values: Record<string, Value>): Value {
  const only = /^\{\{\s*([^{}]+?)\s*\}\}$/.exec(text.trim());
  const get = (name: string) => { if (!Object.hasOwn(values, name)) throw new Error(`There is no value called "${name}".`); return values[name]; };
  return only ? get(only[1]) : text.replace(NAME_IN_TEXT, (_, name) => String(get(name)));
}

/** Every join out of a step. An empty name means the start. */
export function out(flow: Flow, from: string): Join[] {
  if (!from) return [...new Set(flow.start)].map((to) => ({ from, to }));
  const step = flow.steps[from];
  if (!step) return [];
  const next = [...new Set(step.next)];
  return step.do === "if" ? [...next.map((to) => ({ from, to, side: "yes" as const })), ...[...new Set(step.else)].map((to) => ({ from, to, side: "no" as const }))] : next.map((to) => ({ from, to }));
}
/** Every join in the flow whose two ends exist. */
export const joins = (flow: Flow): Join[] => ["", ...Object.keys(flow.steps)].flatMap((id) => out(flow, id)).filter((j) => j.to in flow.steps);

/** The steps that something leads to, all the way from the start. */
export function reached(flow: Flow): Set<string> {
  const seen = new Set<string>(), todo = [""];
  while (todo.length) for (const { to } of out(flow, todo.pop()!)) if (to in flow.steps && !seen.has(to)) { seen.add(to); todo.push(to); }
  return seen;
}

/** A step that leads back to itself, if there is one. */
export function circle(flow: Flow): string | undefined {
  const state = new Map<string, "open" | "done">();
  const visit = (id: string): string | undefined => {
    if (state.get(id) === "done") return;
    if (state.get(id) === "open") return id;
    state.set(id, "open");
    for (const { to } of out(flow, id)) { if (!(to in flow.steps)) continue; const found = visit(to); if (found) return found; }
    state.set(id, "done");
  };
  for (const id of Object.keys(flow.steps)) { const found = visit(id); if (found) return found; }
}

/** Walks a flow the way a run does. A step waits until every join into it has
    been settled. It runs if at least one of them was taken. If none was, it is
    passed over, and so is everything that only it leads to. */
export function walk(flow: Flow, taken: (join: Join) => boolean): { ready(join: Join): "wait" | "run" | "pass" } {
  const seen = reached(flow), left = new Map<string, number>(), live = new Set<string>();
  for (const j of joins(flow)) if (!j.from || seen.has(j.from)) left.set(j.to, (left.get(j.to) ?? 0) + 1);
  return {
    ready(join) {
      left.set(join.to, left.get(join.to)! - 1);
      if (taken(join)) live.add(join.to);
      return left.get(join.to)! > 0 ? "wait" : live.has(join.to) ? "run" : "pass";
    },
  };
}

/** The steps that run when the `if` steps named in `no` all say no. */
export function wouldRun(flow: Flow, no: Set<string>): Set<string> {
  const ran = new Set<string>(), taken = (j: Join) => !j.from || (ran.has(j.from) && (!j.side || (j.side === "no") === no.has(j.from))), w = walk(flow, taken);
  const follow = (from: string) => { for (const j of out(flow, from)) { if (!(j.to in flow.steps)) continue; const r = w.ready(j); if (r === "wait") continue; if (r === "run") ran.add(j.to); follow(j.to); } };
  follow("");
  return ran;
}

export const element = (app: App, id: string) => app.page.find((e) => e.id === id);
/** The element that a step puts something into. */
export const touches = (step: Step): string | undefined => (step.do === "write" || step.do === "question" ? step.to : undefined);
/** The button that starts a flow. */
export const starter = (app: App, flow: string) => app.page.find((e) => e.press === flow);
