/* The agents in the examples are short scripts, so nothing here needs a model
   or a network. Each answers from what its step reads. */
import type { Agent, Request } from "../src/types";

/** What each agent is for. The builder shows this beside its name. */
export const ABOUT: Record<string, string> = {
  Namer: "Names small monsters",
  Keeper: "Says what a monster did with its supper",
  Judge: "Rules on whether a thing is soup",
  Clerk: "Writes down the court's reasons",
  Traveller: "Writes postcards from odd places",
  Poet: "Writes two lines about anything",
};

const has = (text: string, words: string) => new RegExp(`\\b(${words})\\b`, "i").test(text);
const values = (r: Request) => Object.values(r.reads).map(String).filter(Boolean);
const WET = "soup|broth|tea|coffee|cereal|ramen|stew|sea|ocean|lake|pond|bath|rain|puddle|milk|juice|porridge|gazpacho|sauce|curry|ice cream|custard|river|swamp|water|lemonade|wine|hot tub|snow globe|aquarium";
const HELD = "sandwich|toast|bread|pizza|pie|cake|biscuit|hat|sock|chair|cat|dog|stone|brick|book|ladder|shoe|potato|apple|cheese";

/** `random` is there so that a test can always get the same answers. */
export function scripted(random: () => number = Math.random): Record<string, Agent> {
  const last: Record<string, string> = {};
  /** One from the list, and not the same one twice running. */
  const pick = (from: string, list: string[]) => { const left = list.length > 1 ? list.filter((x) => x !== last[from]) : list; return (last[from] = left[Math.floor(random() * left.length)]); };
  return {
    Namer: (r) => {
      const home = values(r)[0] ?? "";
      if (!home.trim()) return pick("Namer", ["Nobody Much", "The Lodger"]);
      const kin = has(home, "bath|sink|pond|sea|rain|kettle|tap|river") ? ["Drippet", "Old Plink", "Gurgle", "Mrs Damp"] : has(home, "stair|stairs|cellar|attic|cupboard|wardrobe|bed") ? ["Grumblewick", "Mothbert", "Little Creak", "Dustin"]
        : has(home, "fridge|oven|kitchen|pantry|toaster|bin|jam|bread") ? ["Crumbelina", "Pickle", "Sir Mould", "Butterfang"] : has(home, "garden|tree|hedge|shed|woods|moon|roof|chimney") ? ["Twiggory", "Mossop", "Sootkin", "Hob"] : ["Bobbin", "Umbert", "Fidget", "Snood", "Wimple"];
      return pick("Namer", kin);
    },
    Keeper: (r) => {
      const [name = "The monster", meal = "nothing"] = values(r), it = meal.toLowerCase().replace(/[.!]$/, "");
      if (!meal.trim() || has(meal, "nothing|none|no")) return `${name} has gone to look in your shoes instead.`;
      if (has(meal, "moths|moth")) return `${name} ate the moths and is now slightly fluffier.`;
      if (has(meal, "soup")) return `${name} drank the soup, wore the bowl, and says thank you.`;
      if (has(meal, "sock|socks")) return `${name} ate one of each pair. This was always the plan.`;
      return pick("Keeper", [`${name} ate ${it} in the dark and hummed about it.`, `${name} has hidden ${it} behind the wall, for winter.`, `${name} did not care for ${it}, but was very polite.`]);
    },
    Judge: (r) => {
      const [thing = "", before] = values(r);
      if (before) return /^soup/i.test(before) ? "Not soup" : "Soup";
      return has(thing, HELD) && !has(thing, "soup") ? "Not soup" : has(thing, WET) || random() < 0.3 ? "Soup" : "Not soup";
    },
    Clerk: (r) => {
      const [thing = "it", ruling = ""] = values(r), it = thing.trim().toLowerCase() || "nothing at all", The = it.replace(/^./, (c) => c.toUpperCase());
      return /^soup/i.test(ruling)
        ? pick("Clerk", [`${The} is wet, it sits still, and nobody can fold it.`, `The court put a spoon in ${it}. The spoon was happy.`, `If ${it} were spilled, you would need a cloth.`])
        : pick("Clerk", [`The court turned ${it} upside down, and nothing came out.`, `${The} can be picked up with one hand.`, `Nobody has ever been served ${it} in a flask.`]);
    },
    Traveller: (r) => {
      const place = values(r).join(" ");
      if (has(place, "moon")) return pick("Traveller", ["Arrived safely. I threw my hat in the air on Tuesday and it is still going up.", "The view is lovely and the shops are shut. They have always been shut."]);
      if (has(place, "sea")) return pick("Traveller", ["Everyone here is a fish, and they all think I am the odd one.", "I have made friends with a crab. We only ever walk sideways."]);
      if (has(place, "cloud")) return pick("Traveller", ["Very soft here. I put down my suitcase and have not seen it since.", "It rained today, and we all went a little further down."]);
      return pick("Traveller", ["You would like it here. Nobody can find the way back.", "The weather is mostly outside. Wish you were too."]);
    },
    Poet: (r) => {
      const about = (values(r)[0] ?? "").trim() || /about ([^.]+)/.exec(r.task)?.[1] || "the evening";
      return pick("Poet", [`I thought that ${about} would never come,\nand then I heard it start to hum.`, `Leave the door open for ${about} tonight.\nIt knows the way without a light.`, `Of all the things that I have met,\n${about} I have not finished yet.`]);
    },
  };
}
