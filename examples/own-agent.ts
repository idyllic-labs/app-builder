/* A program that can stand in for every agent. It gets one request as JSON on
   standard input and prints its answer as JSON. Put a call to a model here.

     bun run play --agent "bun examples/own-agent.ts"                        */
import type { Request } from "../src/types";

const { agent, reads }: Request = JSON.parse(await Bun.stdin.text());
const [first = "nothing"] = Object.values(reads);
console.log(JSON.stringify(agent === "Namer" ? `${first} the Second`.replace(/^./, (c) => c.toUpperCase()) : `${agent} has read "${first}" and has no more to say.`));
