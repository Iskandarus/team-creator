// How far a target holds the rights of a team, and the refusal of a team it must hold more of.

import { SpecError } from '../../spec/fields.mjs';
import { RIGHTS } from './model.mjs';

/** The answers a target may give, the weakest first. */
const ANSWERS = ['none', 'stated', 'partly', 'enforced'];

/** Whether `right` limits the agent of `rights`; one that changes nothing is limited by that, not by its folders. */
function limits(rights, right) {
  if (rights[right] === 'any') return false;
  if (right === 'write') return rights.change;
  if (right === 'change') return !rights.change;
  return true;
}

const limitsOf = (rights) => Object.keys(rights).filter((right) => limits(rights, right));

/** The answer of `target` for each right that limits `agent`; one it says nothing of is held by nothing. */
export function answersOf(target, agent) {
  const given = target.rights?.answers?.(agent) ?? {};
  return Object.fromEntries(limitsOf(agent.rights).map((right) => [right, ANSWERS.includes(given[right]) ? given[right] : 'none']));
}

const weakest = (answers) => ANSWERS.find((answer) => answers.includes(answer));

/** Stops the build when one of `targets` must enforce a right that does not exist, or does not enforce one it must for one of `agents`. */
export function refuseUnheld(targets, agents) {
  for (const target of targets) {
    const must = target.rights?.must ?? [];
    const unknown = must.filter((right) => !RIGHTS.includes(right));
    if (unknown.length > 0) throw new SpecError(`The target ${target.name} must enforce rights that do not exist: ${unknown.join(', ')}. Nothing was written.`);
    const answers = agents.map((agent) => answersOf(target, agent));
    const unheld = must
      .map((right) => [right, weakest(answers.map((given) => given[right]).filter((answer) => answer !== undefined))])
      .filter(([, answer]) => answer !== undefined && answer !== 'enforced');
    if (unheld.length > 0) throw new SpecError(`The target ${target.name} does not enforce rights it must: ${unheld.map(([right, answer]) => `${right} (${answer})`).join(', ')}. Nothing was written.`);
  }
}

/** The sections of `targets` on the rights of `agents` they do not fully hold, in the project as `build` left it. */
export const rightsSections = (targets, agents, build) => targets.filter(({ rights }) => rights?.section !== undefined).map((target) => target.rights.section({ agents: agents.map((agent) => ({ ...agent, answers: answersOf(target, agent) })), kept: build?.kept ?? [] }));
