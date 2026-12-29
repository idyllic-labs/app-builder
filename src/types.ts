/* An app is plain data: a page of elements, some state, and the flows that its
   buttons start. Nothing in it is code, so it can be saved, sent and checked. */

export type Value = string | number;

/** One thing on the page. Every element has one value, which is what it shows
    or what a person typed into it. A flow can read it and write it. */
export type Element = {
  /** Its name. Elements, state and steps share one set of names. */
  id: string;
  type: ElementType;
  /** What it holds when the app opens. For a button, the words on it. For a
      question, the last answer. */
  value: Value;
  /** A few words beside an input, a choice or a tally. */
  label?: string;
  /** What a choice offers. */
  options?: string[];
  /** What kind of picture to draw. The value says which one. */
  of?: string;
  /** The flow that starts when it is pressed. Only for buttons. */
  press?: string;
};
export const ELEMENTS = ["heading", "text", "input", "choice", "button", "picture", "tally", "question"] as const;
export type ElementType = (typeof ELEMENTS)[number];

/** What each kind of step needs. Any text can name a value, as in `{{home}}`. */
type Kinds =
  /** Give an agent a task and keep its answer. */
  | { do: "ask"; agent: string; task: string }
  /** Go one way when the two texts are the same, and the other way when not. */
  | { do: "if"; value: string; is: string; else?: string[] }
  /** Change a value in the state: add a number to it, or replace it. */
  | { do: "set"; name: string; add?: number; value?: string }
  | { do: "wait"; seconds: number }
  /** Stop here, put a question to the person in a `question` element on the page,
      and go on with the answer. With no options the person types one. */
  | { do: "question"; to: string; question: string; options?: string[] }
  /** Put a value into an element on the page. */
  | { do: "write"; to: string; value: string };
export type Step = Kinds & { /** The steps this one leads to. */ next?: string[] };
export const STEPS = ["ask", "if", "set", "wait", "question", "write"] as const;
export type StepType = (typeof STEPS)[number];

export type Flow = { /** The steps that run first. */ start: string[]; steps: Record<string, Step> };

export type App = { name: string; state?: Record<string, Value>; page: Element[]; flows: Record<string, Flow> };

/** What an agent is told. It sees the values that its task names, and no others. */
export type Request = { agent: string; task: string; reads: Record<string, Value> };
/** Anything that can answer: a script, a model, another program. */
export type Agent = (request: Request, signal: AbortSignal) => unknown;

/** `yes` and `no` are the two ways out of an `if`. Other steps have one way out. */
export type Side = "yes" | "no";
/** One join in a flow. `from` is empty for a join from the button. */
export type Join = { from: string; to: string; side?: Side };

/** A question that a flow is waiting on. */
export type Waiting = { flow: string; step: string; element: string; question: string; options?: string[] };

export type Happened =
  | { type: "pressed"; flow: string; element?: string }
  /** One step has led to another. */
  | { type: "passed"; flow: string; join: Join }
  | { type: "began"; flow: string; step: string; reads: Record<string, Value> }
  | { type: "wrote"; flow: string; step: string; element: string; value: Value }
  | ({ type: "waiting" } & Waiting)
  | { type: "answered"; flow: string; step: string; element: string; value: Value }
  | { type: "ended"; flow: string; step: string; result: Value }
  | { type: "failed"; flow: string; step: string; error: string }
  | { type: "done"; flow: string; failed: number };
