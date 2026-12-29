import { expect, test } from "bun:test";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const run = (...a: string[]) => { const r = Bun.spawnSync(["bun", "src/cli.ts", ...a], { cwd: join(import.meta.dir, ".."), env: { ...process.env, NO_COLOR: "1" } }); return { code: r.exitCode, out: r.stdout.toString(), err: r.stderr.toString() }; };

test("check finds the break in the postcards", () => { const r = run("check", "examples/postcards.json"); expect(r.code).toBe(1); expect(r.out).toContain('"post" writes to "message"'); expect(run("check", "examples/soup.json").code).toBe(0); });
test("a run stops at the question, and a second command carries it on", () => {
  const save = join(mkdtempSync(join(tmpdir(), "builder-")), "place.json"), a = run("run", "examples/monsters.json", "knock", "--save", save);
  expect(a.out).toContain("waits for you on the page"); expect(existsSync(save)).toBe(true);
  const b = run("run", "examples/monsters.json", "knock", "--save", save, "--answer", "table=Moths");
  expect(b.code).toBe(0); expect(b.out).not.toContain("Namer reads"); expect(b.out).toContain("slightly fluffier"); expect(existsSync(save)).toBe(false);
});
test("another program can be the agent", () => { const r = run("run", "examples/monsters.json", "knock", "--set", "home=the piano", "--answer", "table=x", "--agent", "bun examples/own-agent.ts"); expect(r.out).toContain("The piano the Second"); });
test("mistakes are explained", () => { expect(run("run", "examples/soup.json", "title").err).toContain("Name a button to press: ask, appeal."); expect(run("check", "nope.json").code).toBe(2); });
