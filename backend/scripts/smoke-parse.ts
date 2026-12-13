/**
 * Runs the call parser on sample messages so the prompt can be tuned without Telegram.
 * Usage: npm run smoke:parse -- "BONK +40% in 48h"
 */
import { parseCall } from "../src/llm/parseCall.js";

const samples = process.argv.slice(2).length
  ? process.argv.slice(2)
  : [
      "SOL above $300 by Friday",
      "BONK +40% in 48h",
      "WIF to $3 by end of month",
      "I think JUP dumps 20% tomorrow",
      "gm everyone",
      "PYTH is going to moon",
    ];

for (const s of samples) {
  console.log(JSON.stringify(s), "->", JSON.stringify(await parseCall(s)));
}
