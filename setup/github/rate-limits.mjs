// Waits out GitHub's rate limits: a gh call refused for one is sent again after each pause of the schedule, for the setup's own calls and, through the kit's runner, for the kit's.

import { replaceRunner, systemRun } from '../../.kit/kit/scripts/autopilot/shell.mjs';

export const PAUSES_S = [15, 30, 60, 90, 120, 180];

/** Whether gh's stderr says GitHub refused the call for a rate limit. */
export const isRateLimit = (stderr) => /rate limit/i.test(stderr) || stderr.includes('HTTP 429') || stderr.includes('unknown owner type');

const pauseCell = new Int32Array(new SharedArrayBuffer(4));

/** Blocks the process for `ms`, since every gh call of the setup and the kit is synchronous. */
export const sleepFor = (ms) => {
  Atomics.wait(pauseCell, 0, 0, ms);
};

let pacing = { say: console.log, sleep: sleepFor };
let depth = 0;

/** Runs the gh call `call` names as `gh <name>`, and again after each pause while GitHub refuses it for a rate limit; answers its last result. */
export function waitingOut(name, call, { say, sleep } = pacing) {
  let result = call();
  for (const [index, seconds] of PAUSES_S.entries()) {
    if (result.ok || !isRateLimit(result.stderr ?? '')) return result;
    say(`gh ${name} hit GitHub's rate limit; trying again in ${seconds} s (pause ${index + 1} of ${PAUSES_S.length}).`);
    sleep(seconds * 1000);
    result = call();
  }
  return result;
}

const kitRunner = (command, args, options) => (command === 'gh' ? waitingOut(args.slice(0, 2).join(' '), () => systemRun(command, args, options)) : systemRun(command, args, options));

/** Makes every gh call wait out rate limits, saying each pause with `say` and pausing with `sleep`, until the answered restore runs; the outermost restore gives the kit its own runner back. */
export function waitOutRateLimits({ say = console.log, sleep = sleepFor } = {}) {
  const outer = pacing;
  pacing = { say, sleep };
  depth += 1;
  if (depth === 1) replaceRunner(kitRunner);
  let restored = false;
  return () => {
    if (restored) return;
    restored = true;
    pacing = outer;
    depth -= 1;
    if (depth === 0) replaceRunner(null);
  };
}
