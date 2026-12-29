/* Prints an app and what happens in it. Without colour every distinction is
   still in the words. */
import { element, joins, reached } from "./flow";
import type { App, Happened, Value, Waiting } from "./types";

export type Ink = { color: boolean };
const paint = (ink: Ink, c: string, t: string) => (ink.color && t ? `\x1b[${c}m${t}\x1b[0m` : t);
export const quiet = (ink: Ink, t: string) => paint(ink, "38;5;246", t);
export const accent = (ink: Ink, t: string) => paint(ink, "38;5;111", t);
export const pink = (ink: Ink, t: string) => paint(ink, "38;5;217", t);
export const amber = (ink: Ink, t: string) => paint(ink, "38;5;222", t);
export const bold = (ink: Ink, t: string) => paint(ink, "1", t);

/** The page, with a number beside everything that can be pressed or answered. */
export function printPage(app: App, values: Record<string, Value>, waiting: Waiting[], ink: Ink): string {
  let n = 0;
  const rows = app.page.flatMap((e) => {
    const v = String(values[e.id] ?? ""), asked = waiting.find((w) => w.element === e.id);
    if (asked) return ["", amber(ink, asked.question), asked.options ? asked.options.map((o) => `${quiet(ink, String(++n))} ${o}`).join("   ") : quiet(ink, `${e.id} = your answer`)];
    switch (e.type) {
      case "heading": return ["", bold(ink, v)];
      case "input": return ["", `${quiet(ink, `${e.label ?? e.id}:`)} ${v}`];
      case "choice": return ["", `${quiet(ink, `${e.label ?? e.id}:`)} ${(e.options ?? []).map((o) => (o === v ? `[${o}]` : o)).join("  ")}`];
      case "button": return ["", `${quiet(ink, String(++n))} ${accent(ink, `( ${v} )`)}`];
      case "picture": return ["", quiet(ink, v ? `a picture of ${{ monster: "the monster " }[e.of ?? ""] ?? ""}${v}` : "an empty picture")];
      case "tally": return ["", `${quiet(ink, `${e.label ?? e.id}:`)} ${v}`];
      default: return v ? ["", ...v.split("\n")] : [];
    }
  });
  return `${bold(ink, app.name)}\n${rows.map((r) => `  ${quiet(ink, "│")} ${r}`).join("\n")}\n`;
}
/** What the numbers on a printed page stand for, in the same order. */
export type Choice = { press: string } | { answer: string; with: string };
export function choices(app: App, waiting: Waiting[]): Choice[] {
  return app.page.flatMap((e): Choice[] => { const w = waiting.find((x) => x.element === e.id); return w ? (w.options ?? []).map((o) => ({ answer: e.id, with: o })) : e.type === "button" ? [{ press: e.id }] : []; });
}

const quote = (v: Value) => (typeof v === "number" ? String(v) : `"${v.replace(/\n/g, " / ")}"`);
/** One line for something that happened, or nothing if it needs no line. */
export function printEvent(app: App, h: Happened, ink: Ink): string | undefined {
  const step = "step" in h ? app.flows[h.flow]?.steps[h.step] : undefined, name = "step" in h ? h.step.padEnd(11) : "";
  switch (h.type) {
    case "pressed": return `${accent(ink, "pressed")}  ${h.element ? quote(element(app, h.element)?.value ?? h.element) : h.flow}`;
    case "began": return step?.do === "ask" ? `  ${name}${quiet(ink, `${step.agent} reads ${Object.entries(h.reads).map(([k, v]) => `${k} ${quote(v)}`).join(" and ") || "nothing"}`)}` : undefined;
    case "waiting": return `  ${name}${amber(ink, "waits for you on the page")}`;
    case "answered": return `  ${name}${quiet(ink, "you answered")} ${quote(h.value)}`;
    case "wrote": return `  ${name}${accent(ink, h.element)} ${quiet(ink, "is now")} ${quote(h.value)}`;
    case "ended": return step?.do === "ask" || step?.do === "set" || step?.do === "if" ? `  ${name}${step.do === "ask" ? `${quiet(ink, "answers")} ${quote(h.result)}` : step.do === "set" ? `${step.name} ${quiet(ink, "is now")} ${quote(h.result)}` : `${quiet(ink, "says")} ${h.result}`}` : undefined;
    case "failed": return `  ${name}${pink(ink, h.error)}`;
  }
}

/** Every flow as a list of its joins, from the button to the page. */
export function printFlows(app: App, ink: Ink): string {
  return Object.entries(app.flows).map(([id, f]) => {
    const by = app.page.filter((e) => e.press === id).map((e) => quote(e.value)).join(", ") || "nothing", seen = reached(f);
    const rows = Object.entries(f.steps).map(([name, s]) => `  ${name.padEnd(11)}${quiet(ink, s.do.padEnd(9))}${s.do === "write" || s.do === "question" ? `${accent(ink, s.to)} on the page` : s.do === "ask" ? s.agent : s.do === "set" ? s.name : s.do === "if" ? `${s.value} is ${s.is}` : `${s.seconds} seconds`}${seen.has(name) ? "" : pink(ink, "  never runs")}${quiet(ink, joins(f).filter((j) => j.from === name).map((j) => `${j.side ? `, ${j.side}` : ","} then ${j.to}`).join(""))}`);
    return `${bold(ink, id)} ${quiet(ink, `starts with ${by}`)}\n${rows.join("\n")}`;
  }).join("\n\n");
}
