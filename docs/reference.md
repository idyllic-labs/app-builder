# Reference

## An app

```ts
type App = {
  name: string;
  state?: Record<string, string | number>;  // values that are not on the page
  page: Element[];                          // from top to bottom
  flows: Record<string, Flow>;
};
type Flow = { start: string[]; steps: Record<string, Step> };
```

Elements, values in the state and steps share one set of names. A name begins with a letter and has letters, numbers and hyphens. Two flows may use the same name for a step.

## Elements

Every element has an `id`, a `type` and a `value`. The value is what it holds when the app opens. A flow can read it and write it.

| Type | Its value | Also takes |
|---|---|---|
| `heading`, `text` | The words | |
| `input` | What was typed | `label` |
| `choice` | The one that was chosen | `label`, `options` |
| `button` | The words on it | `press`, the flow it starts |
| `picture` | Which picture to draw | `of`, the kind: `monster`, `bowl` or `postcard` in the playground |
| `tally` | A number | `label` |
| `question` | The last answer | |

## Steps

Every step can have `next`, a list of the steps it leads to.

| Step | Takes | Comes to |
|---|---|---|
| `ask` | `agent`, `task` | The agent's answer |
| `question` | `to`, `question`, and `options` if there are answers to choose from | The person's answer |
| `write` | `to`, `value` | What was written |
| `set` | `name`, and either `add` or `value` | The new value in the state |
| `if` | `value`, `is` | `yes` or `no`. `next` is for yes and `else` is for no |
| `wait` | `seconds` | The seconds |

`{{name}}` in any `task`, `question`, `value` or `is` stands for a value. A text that is only one name keeps a number as a number. `if` compares without regard to capitals or spaces at the ends.

A step runs when every step that leads to it has finished or been passed over, and at least one of them led here. When a step fails, the steps that depend on it are passed over and the rest go on.

## A session

```ts
const session = new Session(app, { agents, on, saved });
```

`agents` is one function for all of them, or one for each name. An agent is given `{ agent, task, reads }` and a signal that says when to stop.

| Member | What it does |
|---|---|
| `values` | What every element and every value in the state holds now |
| `type(id, value)` | What a person does to an input or a choice |
| `press(id)` | Presses a button. Resolves with `results` and `failed` when the flow has ended |
| `run(flow)`, `isRunning(flow)` | Starts a flow without its button, and tells you if it is running |
| `waiting` | The questions that wait for an answer |
| `answer(id, value)` | Answers the oldest question in an element |
| `save()` | The session as plain data |
| `resume()` | Carries on with the runs in `saved` |
| `change(app)` | Goes on with a changed app. A run that has begun keeps the flow it began with |
| `stop()` | Stops every flow |

Pressing a button again while its flow is running changes nothing.

`on` hears each event: `pressed`, `passed`, `began`, `waiting`, `answered`, `wrote`, `ended`, `failed` and `done`. If it returns a promise, the flow waits for it. The playground uses this to let a light arrive before the next step begins, and to pause between steps.

Save after every event and nothing that finished is lost:

```ts
const session = new Session(app, { agents, saved, on: () => store(session.save()) });
session.resume();
```

After `resume`, a step that had finished is not run again. A question that was waiting is asked again, and so is an agent that had not answered.

## Checking

`check(app, agents)` returns a list of problems. Give it the names of the agents if you know them.

| Code | What is wrong |
|---|---|
| `name` | A name that cannot be used, or is used twice |
| `flow` | A button starts a flow that is not there |
| `gone` | A step uses an element, a value or a step that is not there |
| `unreached` | Nothing leads to a step |
| `unknown` | A text names something that does not exist |
| `early` | A step reads another step's result before it exists, or when it may not |
| `circle` | A flow leads back to itself |
| `agent` | There is no agent with that name |
| `silent` | A flow never changes the page |
| `unused` | No button starts a flow |

`fixes(app, problem)` returns repairs, each with a few words and the changed app. `read(json)` turns JSON into an app, or says which part has the wrong shape.

## Changing an app

Each of these takes an app and returns a new one: `addElement`, `moveElement`, `changeElement`, `removeElement`, `addStep`, `change`, `removeStep`, `join`, `cut`, `pointAt` and `rename`. `addElement`, `addStep` and `pointAt` return `{ app, id }`. `history`, `push`, `undo` and `redo` keep earlier versions.

## Commands

| Command | What it does |
|---|---|
| `builder play <app.json>` | Uses an app in the terminal |
| `builder run <app.json> <button>` | Presses one button and prints what happens |
| `builder check <app.json>` | Prints what is wrong. Ends with 1 if anything is |
| `builder show <app.json>` | Prints its flows |

| Option | |
|---|---|
| `--set name=value` | Fills something in before the button is pressed (`run`) |
| `--answer element=value` | Answers a question (`run`) |
| `--save file` | Keeps the place in a file, and carries on from it (`play`, `run`) |
| `--agent "command"` | Uses your own program for every agent |

A command that was used wrongly ends with 2. `run` ends with 1 if a step failed.
