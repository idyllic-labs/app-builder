import monsters from "../examples/monsters.json";
import postcards from "../examples/postcards.json";
import soup from "../examples/soup.json";
import { read, type App, type Flow, type Step } from "../src/index";
export const apps = { monsters: read(monsters), soup: read(soup), postcards: read(postcards) };
/** A small app with one flow, a box to type in and a line to write on. */
export const small = (steps: Record<string, Step>, start: string[] = [Object.keys(steps)[0]], state?: App["state"]): App => ({ name: "Small", state, page: [{ id: "box", type: "input", value: "a" }, { id: "go", type: "button", value: "Go", press: "f" }, { id: "line", type: "text", value: "" }, { id: "slot", type: "question", value: "" }], flows: { f: { start, steps } satisfies Flow } });
export const echo = (r: { task: string }) => r.task;
export const tick = () => new Promise((r) => setTimeout(r, 0));
