#!/usr/bin/env bun
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { scripted } from "../examples/agents";
import { check, read } from "./check";
import { command } from "./command";
import { element } from "./flow";
import { NAME } from "./name";
import { Session, type Saved } from "./run";
import { amber, choices, pink, printEvent, printFlows, printPage, quiet } from "./terminal";
import type { App, Happened } from "./types";

const HELP = `${NAME}

  builder play <app.json>            use an app here
  builder run <app.json> <button>    press one button and print what happens
  builder check <app.json>           find what is wrong with an app
  builder show <app.json>            print its flows

  --set name=value                   fill something in first (run)
  --answer element=value             answer a question (run)
  --save <file>                      keep the place, and carry on from it (play, run)
  --agent "<command>"                use your own program for every agent
`;
const ink = { color: !!process.stdout.isTTY && !process.env.NO_COLOR };
const fail = (say: string): never => { console.error(pink({ color: !!process.stderr.isTTY && !process.env.NO_COLOR }, say)); process.exit(2); };
const pair = (t: string) => { const at = t.indexOf("="); if (at < 1) fail(`Write ${JSON.stringify(t)} as name=value.`); return [t.slice(0, at).trim(), t.slice(at + 1).trim()] as const; };
const load = (path: string): App => { try { return read(readFileSync(path, "utf8")); } catch (e) { return fail(`${path}: ${(e as Error).message}`); } };

let args: ReturnType<typeof options>;
function options() { return parseArgs({ allowPositionals: true, options: { set: { type: "string", multiple: true }, answer: { type: "string", multiple: true }, save: { type: "string" }, agent: { type: "string" }, help: { type: "boolean", short: "h" } } }); }
try { args = options(); } catch (e) { fail((e as Error).message); }
const { values: opt, positionals: [what, path, button] } = args!;

if (opt.help || !what || !path) { console.log(HELP); process.exit(what && !opt.help ? 2 : 0); }
const app = load(path), agents = opt.agent ? command(opt.agent.split(/\s+/)) : scripted(), problems = check(app, opt.agent ? undefined : Object.keys(scripted()));

/** Opens the app, from the saved place if there is one, and saves it after everything that happens. */
function open(on: (h: Happened) => void) {
  const saved: Saved | undefined = opt.save && existsSync(opt.save) ? JSON.parse(readFileSync(opt.save, "utf8")) : undefined;
  const session: Session = new Session(app, { agents, saved, on: (h) => { on(h); if (opt.save && h.type !== "done") keep(); } });
  const keep = () => { if (opt.save) writeFileSync(opt.save, JSON.stringify(session.save(), null, 2)); };
  return { session, keep, saved };
}

if (what === "check") {
  for (const p of problems) console.log(`${p.code.padEnd(9)} ${p.say}`);
  if (!problems.length) console.log("Nothing is wrong.");
  process.exit(problems.length ? 1 : 0);
} else if (what === "show") {
  console.log(printFlows(app, ink));
} else if (what === "run") {
  const by = button ? element(app, button) : undefined;
  if (by?.type !== "button") fail(`Name a button to press: ${app.page.filter((e) => e.type === "button").map((e) => e.id).join(", ")}.`);
  const answers = (opt.answer ?? []).map(pair);
  const { session, keep, saved } = open((h) => {
    const line = printEvent(app, h, ink); if (line) console.log(line);
    if (h.type !== "waiting") return;
    const at = answers.findIndex(([k]) => k === h.element);
    if (at >= 0) { const [[, v]] = answers.splice(at, 1); queueMicrotask(() => session.answer(h.element, v)); }
  });
  for (const [k, v] of (opt.set ?? []).map(pair)) try { session.type(k, v); } catch (e) { fail((e as Error).message); }
  const going = session.resume(), done = Promise.all(going.length ? going : [session.press(button)]);
  void saved;
  // Nothing more can happen by itself when a question is all that is left.
  const still = setInterval(() => {
    if (!session.waiting.length || answers.some(([k]) => session.waiting.some((w) => w.element === k))) return;
    clearInterval(still); keep();
    for (const w of session.waiting) console.log(`\n${amber(ink, w.question)}\nAnswer with --answer ${w.element}=${w.options ? `"${w.options[0]}"` : "..."}${opt.save ? "" : ", and add --save place.json to keep the place"}`);
    process.exit(0);
  }, 60);
  const ended = await done; clearInterval(still);
  if (opt.save) rmSync(opt.save, { force: true });
  console.log(`\n${printPage(app, session.values, [], ink)}`);
  process.exit(ended.some((o) => Object.keys(o.failed).length) ? 1 : 0);
} else if (what === "play") {
  const { session, keep, saved } = open((h) => {
    const line = printEvent(app, h, ink); if (line) console.log(line);
    if (h.type === "waiting" || h.type === "done") setTimeout(() => { page(); keep(); }, 0);
  });
  const lines = createInterface({ input: process.stdin, output: process.stdout, prompt: "> " });
  const page = () => { console.log(`\n${printPage(app, session.values, session.waiting, ink)}`); lines.prompt(); };
  for (const p of problems) console.log(pink(ink, p.say));
  const typed = app.page.find((e) => e.type === "input" || e.type === "choice");
  console.log(quiet(ink, `Type a number to press it${typed ? `, or ${typed.id} = something to fill it in` : ""}. "flow" prints the flows and "quit" ends.`));
  if (saved && Object.keys(saved.runs).length) { console.log(quiet(ink, "Carrying on from where you were.")); void session.resume(); } else page();
  lines.on("line", (raw) => {
    const line = raw.trim(), pick = choices(app, session.waiting)[Number(line) - 1];
    if (line === "quit" || line === "q") return lines.close();
    if (line === "flow") { console.log(`\n${printFlows(app, ink)}\n`); return lines.prompt(); }
    if (!line) return page();
    try {
      if (pick) { if ("press" in pick) void session.press(pick.press).catch((e) => { console.log(pink(ink, e.message)); lines.prompt(); }); else session.answer(pick.answer, pick.with); return; }
      if (!line.includes("=")) throw new Error(`There is no ${line} here.`);
      const at = line.indexOf("="), id = line.slice(0, at).trim(), v = line.slice(at + 1).trim(), e = element(app, id);
      if (session.waiting.some((w) => w.element === id)) return session.answer(id, v);
      if (e?.type !== "input" && e?.type !== "choice") throw new Error(`"${id}" cannot be filled in.`);
      if (e.type === "choice" && !e.options?.includes(v)) throw new Error(`Choose one of ${e.options?.join(", ")}.`);
      session.type(id, v); page();
    } catch (e) { console.log(pink(ink, (e as Error).message)); lines.prompt(); }
  });
  lines.on("close", () => { keep(); process.exit(0); });
} else fail(`There is no command called ${what}.\n\n${HELP}`);
