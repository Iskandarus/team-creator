// Waits out GitHub's rate limits: a gh call refused for one is sent again after each pause of the schedule, for the setup's own calls and, through the kit's runner, for the kit's.

import { isBurstRefusal, isRepeatable } from '../../.kit/kit/scripts/autopilot/gh-burst/refusal.mjs';
import { replaceRunner, systemRun } from '../../.kit/kit/scripts/autopilot/shell.mjs';

export const PAUSES_S = [15, 30, 60, 90, 120, 180];

const isRateLimit = (stderr) => /rate limit/i.test(stderr) || stderr.includes('HTTP 429') || stderr.includes('unknown owner type');

/** Whether `result` of the gh call `args` is a refusal to wait out: by a text that says the rate limit whatever the call, or by one of the kit's, which says a burst too, for a call the kit would send again itself. */
const isWaitedOut = (result, args, input) => isRateLimit(result.stderr ?? '') || (isBurstRefusal(result) && isRepeatable(args, input));

const pauseCell = new Int32Array(new SharedArrayBuffer(4));

/** Blocks the process for `ms`. */
export const sleepFor = (ms) => {
  Atomics.wait(pauseCell, 0, 0, ms);
};

let pacing = { say: console.log, sleep: sleepFor };
let depth = 0;

/** Runs `call`, the gh call of `args` with `input` on its stdin, and again after each pause while GitHub refuses it for a rate limit or a burst; answers its last result. */
export function waitingOut(args, call, input) {
  const { say, sleep } = pacing;
  let result = call();
  for (const [index, seconds] of PAUSES_S.entries()) {
    if (result.ok || !isWaitedOut(result, args, input)) return result;
    say(`gh ${args.slice(0, 2).join(' ')} hit GitHub's rate limit; trying again in ${seconds} s (pause ${index + 1} of ${PAUSES_S.length}).`);
    sleep(seconds * 1000);
    result = call();
  }
  return result;
}

/** `result` as the kit does not send its call again: a refusal the kit would wait out once more, after this schedule ran out, is marked timed out. */
const waitedOut = (result, args, { input }) => (isBurstRefusal(result) && isRepeatable(args, input) ? { ...result, timedOut: true } : result);

/** The runner the kit's calls go through: a gh call waits out rate limits here, except one the kit sends only `once`. */
function kitRunner(command, args, options) {
  const call = () => systemRun(command, args, options);
  return command !== 'gh' || options.once ? call() : waitedOut(waitingOut(args, call, options.input), args, options);
}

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
