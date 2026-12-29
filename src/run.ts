/* An open app: what its elements and state hold now, and the flows that are
   running. It draws nothing. The terminal and the web page both use this. */
import { circle, element, fill, out, reads, walk } from "./flow";
import type { Agent, App, Flow, Happened, Join, Request, Step, Value, Waiting } from "./types";

export type Options = {
  /** One function for every agent, or one for each name. */
  agents?: Agent | Record<string, Agent>;
  /** Hears everything that happens. If it returns a promise the flow waits for
      it, which is how the page lets a light arrive before the next step begins. */
  on?: (happened: Happened) => unknown;
  /** Where an earlier session had got to. Call `resume` to carry on from there. */
  saved?: Saved;
};
export type Outcome = { /** What each step that ran came to. */ results: Record<string, Value>; /** Why each step that failed did. */ failed: Record<string, string> };
/** The place of one run. The flow is kept with it, so that changing the app
    does not change a run that has already begun. */
type Place = Outcome & { flow: Flow; by?: string; /** The steps that have begun. */ begun: string[] };
/** Everything a session needs to carry on later. It is plain data, like the app. */
export type Saved = { values: Record<string, Value>; runs: Record<string, Place> };

type Run = { place: Place; stop: AbortController; done: Promise<Outcome> };
type Held = Waiting & { answer: (value: Value) => void; fail: (error: Error) => void };

export class Session {
  /** What every element and every value in the state holds now. */
  values: Record<string, Value>;
  #running = new Map<string, Run>();
  #held: Held[] = [];

  constructor(public app: App, private options: Options = {}) { this.values = { ...first(app), ...options.saved?.values }; }

  /** What a person does to an input or a choice. */
  type(id: string, value: Value): void {
    if (!element(this.app, id)) throw new Error(`There is nothing called "${id}" on the page.`);
    this.values = { ...this.values, [id]: value };
  }

  /** Presses a button. Pressing it again while its flow runs changes nothing. */
  press(id: string): Promise<Outcome> {
    const button = element(this.app, id);
    if (!button) return Promise.reject(new Error(`There is nothing called "${id}" on the page.`));
    if (!button.press) return Promise.resolve({ results: {}, failed: {} });
    return this.run(button.press, id);
  }

  run(flow: string, by?: string): Promise<Outcome> {
    const now = this.#running.get(flow); if (now) return now.done;
    const f = this.app.flows[flow];
    if (!f) return Promise.reject(new Error(`There is no flow called "${flow}".`));
    const round = circle(f); if (round) return Promise.reject(new Error(`"${round}" leads back to itself, so the flow would never end.`));
    return this.#go(flow, { flow: f, by, results: {}, failed: {}, begun: [] }, true);
  }
  isRunning(flow: string) { return this.#running.has(flow); }
  stop() { for (const r of this.#running.values()) r.stop.abort(); }

  /** The questions that flows are waiting on, the oldest first. */
  get waiting(): Waiting[] { return this.#held.map(({ answer: _a, fail: _f, ...w }) => w); }
  /** Answers the oldest question in an element. The flow that asked it goes on. */
  answer(id: string, value: Value): void {
    const held = this.#held.find((h) => h.element === id);
    if (!held) throw new Error(`Nothing is being asked in "${id}".`);
    held.answer(value);
  }

  /** The session as plain data. A step that has ended is not run again after
      `resume`. A question is asked again, and so is an agent that had not answered. */
  save(): Saved { return structuredClone({ values: this.values, runs: Object.fromEntries([...this.#running].map(([k, r]) => [k, r.place])) }); }
  /** Carries on with the runs that `saved` had not finished. */
  resume(): Promise<Outcome>[] {
    const runs = Object.entries(this.options.saved?.runs ?? {}).filter(([id]) => !this.#running.has(id));
    return runs.map(([id, place]) => this.#go(id, structuredClone(place), false));
  }

  /** Carries on with a changed app. An element keeps what it holds, unless what
      it starts with is the thing that changed. */
  change(app: App): void {
    const was = first(this.app), start = first(app);
    this.values = Object.fromEntries(Object.entries(start).map(([k, v]) => [k, k in this.values && was[k] === v ? this.values[k] : v]));
    this.app = app;
    for (const h of [...this.#held]) if (!element(app, h.element)) h.fail(new Error(`"${h.element}" was taken off the page while it held a question.`));
  }

  #go(id: string, place: Place, fresh: boolean) {
    // It begins a moment later, so that a session saved from the first event already holds the run.
    const stop = new AbortController(), done = Promise.resolve().then(() => this.#follow(id, place, stop.signal, fresh)).finally(() => this.#running.delete(id));
    this.#running.set(id, { place, stop, done });
    return done;
  }

  async #follow(id: string, place: Place, stop: AbortSignal, fresh: boolean): Promise<Outcome> {
    const { flow, results, failed, begun } = place, on = async (h: Happened) => { await this.options.on?.(h); };
    /* A join is taken if the step before it ran, and if it is on the side that an `if` chose. */
    const taken = (j: Join) => !j.from || (j.from in results && (!j.side || results[j.from] === j.side)), w = walk(flow, taken);
    const follow = async (from: string): Promise<void> => {
      await Promise.all(out(flow, from).filter((j) => j.to in flow.steps).map(async (j) => {
        // After a restart the way here is already known, so it is not told again.
        if (taken(j) && !stop.aborted && !begun.includes(j.to)) await on({ type: "passed", flow: id, join: j });
        const next = w.ready(j);
        if (next === "wait") return;
        if (next === "run" && !stop.aborted && !(j.to in results) && !(j.to in failed)) await this.#step(id, place, j.to, stop, on);
        await follow(j.to);
      }));
    };
    if (fresh) await on({ type: "pressed", flow: id, element: place.by });
    await follow("");
    await on({ type: "done", flow: id, failed: Object.keys(failed).length });
    return { results, failed };
  }

  async #step(id: string, place: Place, name: string, stop: AbortSignal, on: (h: Happened) => Promise<void>) {
    const { flow, results, failed, begun } = place, step = flow.steps[name];
    try {
      const all = { ...results, ...this.values }, seen: Record<string, Value> = {};
      for (const r of reads(step)) { if (!Object.hasOwn(all, r)) throw new Error(r in flow.steps ? `"${r}" has not run yet.` : `Nothing is called "${r}".`); seen[r] = all[r]; }
      if (!begun.includes(name)) begun.push(name);
      await on({ type: "began", flow: id, step: name, reads: seen });
      const result = await this.#do(id, step, name, all, seen, stop, on);
      if (stop.aborted) throw new Error("Stopped.");
      /* Nothing is awaited between a change and its result, so a saved session
         never holds one without the other. */
      if (step.do === "set") this.values = { ...this.values, [step.name]: result };
      if (step.do === "write" || step.do === "question") this.values = { ...this.values, [step.to]: result };
      results[name] = result;
      if (step.do === "write") await on({ type: "wrote", flow: id, step: name, element: step.to, value: result });
      if (step.do === "question") await on({ type: "answered", flow: id, step: name, element: step.to, value: result });
      await on({ type: "ended", flow: id, step: name, result });
    } catch (error) {
      failed[name] = stop.aborted ? "Stopped." : error instanceof Error ? error.message : String(error);
      await on({ type: "failed", flow: id, step: name, error: failed[name] });
    }
  }

  /** What a step comes to. */
  async #do(id: string, step: Step, name: string, all: Record<string, Value>, seen: Record<string, Value>, stop: AbortSignal, on: (h: Happened) => Promise<void>): Promise<Value> {
    const there = (to: string) => { if (!element(this.app, to)) throw new Error(`There is nothing called "${to}" on the page.`); };
    switch (step.do) {
      case "ask": return this.#ask({ agent: step.agent, task: String(fill(step.task, all)), reads: seen }, stop);
      case "if": return same(fill(step.value, all), fill(step.is, all)) ? "yes" : "no";
      case "wait": await pause(step.seconds * 1000, stop); return step.seconds;
      case "write": there(step.to); return fill(step.value, all);
      case "set":
        if (!Object.hasOwn(this.app.state ?? {}, step.name)) throw new Error(`The state has no value called "${step.name}".`);
        return step.add !== undefined ? (Number(this.values[step.name]) || 0) + step.add : fill(step.value ?? "", all);
      case "question": {
        there(step.to);
        const asked: Waiting = { flow: id, step: name, element: step.to, question: String(fill(step.question, all)), ...(step.options?.length && { options: step.options }) };
        let held!: Held;
        const answer = until(stop, new Promise<Value>((yes, no) => { held = { ...asked, answer: yes, fail: no }; this.#held.push(held); }));
        answer.catch(() => {});
        await on({ type: "waiting", ...asked });
        return answer.finally(() => { this.#held = this.#held.filter((h) => h !== held); });
      }
    }
  }

  async #ask(request: Request, stop: AbortSignal): Promise<Value> {
    const { agents } = this.options, agent = typeof agents === "function" ? agents : agents && Object.hasOwn(agents, request.agent) ? agents[request.agent] : undefined;
    if (!agent) throw new Error(`There is no agent called "${request.agent}".`);
    const answer = await until(stop, Promise.resolve(agent(request, stop)));
    if (typeof answer !== "string" && typeof answer !== "number") throw new Error(`"${request.agent}" has to answer with text or a number.`);
    return answer;
  }
}

const first = (app: App): Record<string, Value> => ({ ...app.state, ...Object.fromEntries(app.page.map((e) => [e.id, e.value])) });
const same = (a: Value, b: Value) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
/** The promise, unless the run is stopped first. */
const until = <T>(stop: AbortSignal, p: Promise<T>): Promise<T> => new Promise((yes, no) => { stop.addEventListener("abort", () => no(new Error("Stopped.")), { once: true }); p.then(yes, no); });
const pause = (ms: number, stop: AbortSignal) => { let t: ReturnType<typeof setTimeout>; return until(stop, new Promise<void>((yes) => { t = setTimeout(yes, ms); })).finally(() => clearTimeout(t)); };
