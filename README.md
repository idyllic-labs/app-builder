# Idyllic App Builder

Idyllic App Builder makes small AI apps from two parts: a page, and the flows that its buttons start. A flow asks agents for work, can stop to ask the person a question, and ends by changing the same page.

![A page lies beside four steps. A light leaves its button, runs round the edge and into the first step. A monster stands up out of the page, a question appears in front of it, and once it is answered two lines of text are written below](assets/hero.gif)

[Playground](https://idylliclabs.com/projects/app-builder#playground) · [Write-up](https://idylliclabs.com/projects/app-builder#write-up) · [Reference](docs/reference.md)

## Run it

You need [Bun](https://bun.sh) 1.3 or later. No account or model is involved.

```sh
git clone https://github.com/idyllic-labs/app-builder.git
cd app-builder
bun install
bun run play
```

This opens Small Monsters in the terminal. Type `1` to knock, and `home = behind the piano` to knock somewhere else. When the monster is hungry the page has numbered answers, and the flow goes on with the one you choose. The agents are short scripts.

The [playground](https://idylliclabs.com/projects/app-builder#playground) runs the same app in a web page, with its flow beside it.

![Small Monsters in the playground. On the right, the page shows a purple monster called Grumblewick and asks what it should have for supper. On the left, the flow has reached the step called supper, which is amber because it waits for an answer](assets/playground.png)

## A small example

An app is plain data. This one has a box to type in, a button and a line of text. It is part of [`examples/smallest.ts`](examples/smallest.ts):

```ts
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
```

The button names the flow it starts, and the last step names the element it changes. `{{shout}}` stands for whatever is in the box. The rest of the file presses the button and prints what `check` found, then what the line of text says. `bun run smallest` prints:

```text
[]
hello, hello...
```

## How it works

![The page on the right and its flow on the left. A wire leaves the Knock button and enters the step called name. Wires go on to draw, greet and supper, and each of those is joined to one element on the page. Supper asks a question there, and its answer leads to feed and tell](assets/loop.svg)

- **One set of names.** Elements, saved values and steps share their names, so a step can read what a person typed, what any earlier step came to, or what the page shows now. An agent sees only the values that its task names.
- **Several at once.** Steps that start from the same place run at the same time. A step with several wires into it waits until each has been settled.
- **Questions.** A `question` step puts a real element on the page and waits. The same run carries on with the answer, and it still has every earlier result.
- **A saved place.** `session.save()` is plain data. Open the app with it later and call `resume()`, and steps that had finished do not run again.

`run` presses one button and prints each thing that happens:

```sh
bun builder run examples/monsters.json knock --answer table=Moths
```

![The run in a terminal. The Namer answers Grumblewick, the page changes twice, and the flow waits. After the answer Moths, the Keeper says that Grumblewick ate them and is now slightly fluffier](assets/terminal.svg)

The Namer picks from several names, so yours may differ. Leave out the answer and the flow stops at the question. With `--save` it can be carried on by another command:

```sh
bun builder run examples/monsters.json knock --save place.json
bun builder run examples/monsters.json knock --save place.json --answer "table=Old soup"
```

The second command does not ask the Namer again.

## Finding a broken wire

`check` reads an app without running it. One of the three examples has a fault:

```sh
bun builder check examples/postcards.json
```

```text
gone      "post" writes to "message", and there is nothing called that on the page.
```

It also finds steps that nothing leads to, values that are read before they exist or on only one side of an `if`, missing agents and flows that lead back to themselves. In the playground the fault is a wire that ends in the air. You can press the button and watch the light fall off it, then drag the end to an element.

![Far Postcards in the playground. The picture of the moon has arrived on the page. The wire from the step called post ends in a pink dot beside the page, and a message offers to write to the element called back](assets/broken.png)

## Use your own agent

An agent is a function, or any program that reads one JSON request and prints its answer as JSON on the last line.

```sh
bun run play --agent "bun examples/own-agent.ts"
```

The request has `agent`, `task` and `reads`. [`examples/own-agent.ts`](examples/own-agent.ts) is a complete program that needs no model. In code, use `command(["bun", "examples/own-agent.ts"])` from `idyllic-app-builder/command`. The command runs with your permissions.

## What is inside

| Path | Contents |
|---|---|
| [`src/run.ts`](src/run.ts) | An open app: running flows, waiting for a person, saving and carrying on |
| [`src/flow.ts`](src/flow.ts) | What leads where, and filling values into a text |
| [`src/check.ts`](src/check.ts) | Finding faults, offering repairs and reading an app from JSON |
| [`src/edit.ts`](src/edit.ts) | Every change the playground can make, and undo |
| [`src/cli.ts`](src/cli.ts), [`src/terminal.ts`](src/terminal.ts) | The commands and what they print |
| [`examples/`](examples) | Small Monsters, Soup Court, Far Postcards and their agents |
| [`test/`](test) | Tests, including one that closes an app after every event and checks that it ends up the same |

The runtime has no dependencies. Everything but `cli.ts` and `command.ts` also runs in a web page. [docs/reference.md](docs/reference.md) lists every element, step, command and event. The web page itself is not in this repository.

## Limits

- An app has one page and no users, accounts or database.
- A flow cannot repeat a step. A wire that leads back is reported as a fault.
- An agent's answer is text or a number, and a step cannot pick out a part of it.
- An agent that was still working when an app was closed is asked again, so work it does outside the app can happen twice.
- It is a study at version 0.1. The format may change.

## Related work

- [n8n](https://docs.n8n.io/) joins services in a graph of steps, and has forms that can start a workflow or appear in the middle of one.
- [Bubble](https://bubble.io) and [Retool](https://retool.com) build pages whose buttons start workflows.
- [HyperCard](https://en.wikipedia.org/wiki/HyperCard) let people make a card and say what its buttons do in the same place.

## License

[MIT](LICENSE). Made by William Chen at Idyllic Labs. The page builder in the 2024 app was designed by Julius Lattke.
