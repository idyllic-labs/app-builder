/* One button, one agent and one line of text. */
import { check, Session, type App } from "../src/index";

const app: App = {
  name: "Echo",
  page: [
    { id: "shout", type: "input", value: "hello" },
    { id: "go", type: "button", value: "Shout", press: "answer" },
    { id: "wall", type: "text", value: "" },
  ],
  flows: {
    answer: {
      start: ["hear"],
      steps: {
        hear: { do: "ask", agent: "Canyon", task: "Repeat {{shout}}.", next: ["paint"] },
        paint: { do: "write", to: "wall", value: "{{hear}}" },
      },
    },
  },
};

const Canyon = ({ reads }: { reads: Record<string, string | number> }) => `${reads.shout}, ${reads.shout}...`;
const session = new Session(app, { agents: { Canyon } });
await session.press("go");

console.log(check(app));
console.log(session.values.wall);
