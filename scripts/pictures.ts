/* Draws the pictures in the README from the real app and a real run, so they
   cannot drift from what the code does.

     bun run pictures                                                       */
import { scripted } from "../examples/agents";
import monsters from "../examples/monsters.json";
import { read, Session, touches, type Happened } from "../src/index";
import { printEvent } from "../src/terminal";

const app = read(monsters), here = (path: string) => new URL(`../${path}`, import.meta.url);
const GROUND = "#0f1012", CARD = "#212127", TEXT = "#eaedf3", BODY = "#a9adb6", BLUE = "#8fb8ff", AMBER = "#ffcf70", PAPER = "#f1efe8", INK = "#1d1e22";
const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace";
const safe = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** A run of text with a known width, so that every monospace font lines up. */
const text = (x: number, y: number, t: string, fill = TEXT, size = 15) => { const w = t.trim(); return w && `<text x="${(x + t.indexOf(w) * size * 0.602).toFixed(1)}" y="${y}" fill="${fill}" font-size="${size}" textLength="${(w.length * size * 0.602).toFixed(1)}" lengthAdjust="spacingAndGlyphs">${safe(w)}</text>`; };
const picture = (w: number, h: number, label: string, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${safe(label)}"><rect width="${w}" height="${h}" rx="18" fill="${GROUND}"/><g font-family="${MONO}">${body}</g></svg>\n`;

/* The terminal: one whole run, with the answer given on the way. */
const lines: string[] = ["$ bun builder run examples/monsters.json knock --answer table=Moths", ""];
const session: Session = new Session(app, { agents: scripted(() => 0), on: (h: Happened) => { const l = printEvent(app, h, { color: true }); if (l) lines.push(l); if (h.type === "waiting") queueMicrotask(() => session.answer("table", "Moths")); } });
await session.press("knock");
const HUE: Record<string, string> = { 246: BODY, 111: BLUE, 222: AMBER, 217: "#ffaab3" }, size = 14.5, step = size * 0.602;
const body = lines.map((row, r) => {
  let fill = TEXT, col = 0;
  return row.split(/(\x1b\[[\d;]*m)/).map((part) => {
    const code = /^\x1b\[([\d;]*)m$/.exec(part)?.[1];
    if (code !== undefined) { fill = code === "0" ? TEXT : HUE[code.slice(5)] ?? TEXT; return ""; }
    const out = [...part.matchAll(/\S+(?: \S+)*/g)].map((m) => text(28 + (col + m.index) * step, 42 + r * 25, m[0], r ? fill : BODY, size)).join(""); col += part.length; return out;
  }).join("");
}).join("");
await Bun.write(here("assets/terminal.svg"), picture(860, 42 + lines.length * 25 + 8, "One run in a terminal. The Namer names the monster, the page changes twice, the flow waits for an answer, and the Keeper reports what the monster did with the moths.", body));

/* The loop: the page, the flow and what joins them, read from the app's data. */
const flow = app.flows.meet, X = { name: 60, supper: 236, feed: 412, write: 412 }, node = (x: number, y: number, name: string, sub: string, hue = BODY) => `<rect x="${x}" y="${y}" width="142" height="48" rx="14" fill="${CARD}"/>${text(x + 16, y + 21, name)}${text(x + 16, y + 38, sub, hue, 13)}`;
const line = (d: string, hue = BLUE) => `<path d="${d}" fill="none" stroke="${hue}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`, dot = (x: number, y: number, hue = BLUE) => `<circle cx="${x}" cy="${y}" r="5" fill="${hue}"/>`;
const rows: Record<string, number> = { knock: 84, portrait: 146, who: 208, table: 270, news: 332 }, label: Record<string, string> = { knock: "Knock", portrait: "portrait", who: "who", table: "a question", news: "news" };
const PX = 660, page = `<rect x="${PX}" y="40" width="220" height="338" rx="22" fill="${PAPER}"/>${Object.entries(rows).map(([id, y]) => `<rect x="${PX + 18}" y="${y - 22}" width="184" height="44" rx="12" fill="${id === "knock" ? INK : id === "table" ? AMBER : "#dedbd0"}"/>${text(PX + 110 - (label[id].length * 15 * 0.602) / 2, y + 5, label[id], id === "knock" ? PAPER : INK)}`).join("")}`;
const at: Record<string, [number, number, string, string]> = { name: [X.name, 208 - 24, "name", "Namer"], draw: [X.write, 146 - 24, "draw", "writes"], greet: [X.write, 208 - 24, "greet", "writes"], supper: [X.supper, 270 - 24, "supper", "asks you"], feed: [X.supper, 332 - 24, "feed", "Keeper"], tell: [X.write, 332 - 24, "tell", "writes"] };
if (Object.keys(at).sort().join() !== Object.keys(flow.steps).sort().join()) throw new Error("The monsters have changed. Draw the loop again.");
const back = Object.entries(flow.steps).filter(([, s]) => touches(s)).map(([id, s]) => { const [x, y] = at[id], to = rows[touches(s)!]; return line(`M${x + 142} ${y + 24} H${PX}`, s.do === "question" ? AMBER : BLUE) + dot(PX, to, s.do === "question" ? AMBER : BLUE); }).join("");
const wires = line(`M${PX} 84 H648 Q638 84 638 74 V36 Q638 24 626 24 H40 Q28 24 28 36 V196 Q28 208 40 208 H60`) + dot(PX, 84) + line("M202 208 C300 208 320 146 412 146") + line("M202 208 H412") + line("M202 208 C222 208 216 270 236 270") + line("M307 294 V308") + line("M378 332 H412");
await Bun.write(here("assets/loop.svg"), picture(908, 408, "The page on the right and its flow on the left. A wire leaves the Knock button, goes round and enters the step called name. From there wires go to draw, greet and supper, and each comes back to one element on the page. Supper asks a question there, and its answer leads to feed and tell.", wires + back + page + Object.values(at).map(([x, y, a, b]) => node(x, y, a, b, b === "asks you" ? AMBER : BODY)).join("")));
console.log("Drew assets/terminal.svg and assets/loop.svg.");
