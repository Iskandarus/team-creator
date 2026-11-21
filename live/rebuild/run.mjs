// The creator's turns of one live attempt: the creator session and the stand-in owner until the go and one turn after it, and the short JSON a run's record uses.

import { join } from 'node:path';
import { gitState, standIn } from '../session.mjs';

export const BRANCH = 'creator/build-team';

/** The call of a recorded run: no level, so Client, and the language the record in git needs. */
export const CALL = '/autopilot-creator Ask me in English: this session is recorded in a public repository.';

export const SPEC_KEPT = join('.git', 'autopilot', 'creator', 'team-spec.json');

/** JSON with the first two levels on lines of their own and anything deeper on one line, so a recorded spec stays short. */
function shortJson(value, depth) {
  if (value === null || typeof value !== 'object' || depth > 1) return JSON.stringify(value);
  const pad = '  '.repeat(depth + 1);
  const entries = Array.isArray(value) ? value.map((item) => `${pad}${shortJson(item, depth + 1)}`) : Object.entries(value).map(([key, item]) => `${pad}${JSON.stringify(key)}: ${shortJson(item, depth + 1)}`);
  const [open, close] = Array.isArray(value) ? ['[', ']'] : ['{', '}'];
  return [open, entries.join(',\n'), '  '.repeat(depth) + close].join('\n');
}

export const recordJson = (value) => `${shortJson(value, 0)}\n`;

/** The turns of the creator `session` in `repo` with the stand-in answering from `answers`, each pushed into `turns` as it ends so a failed turn keeps the earlier ones. */
export function turnsUntilGo({ repo, env, folder, maxTurns, call, answers, session, turns = [], owner = standIn }) {
  let cost = 0;
  let prompt = call;
  let goSent = false;
  while (turns.length < maxTurns) {
    const reply = session.turn(prompt);
    cost += reply.cost;
    const entry = { creator: reply.text, state: gitState(repo), reply: null, go: false, afterGo: goSent };
    turns.push(entry);
    if (goSent) break;
    const answer = owner({ answers, message: reply.text, folder, env });
    cost += answer.cost;
    Object.assign(entry, { reply: answer.reply, go: answer.go });
    goSent = answer.go;
    prompt = answer.reply;
  }
  return { session: session.id, turns, cost };
}
