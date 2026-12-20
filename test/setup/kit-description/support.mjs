// The stand-in of a kit that carries its own description, built from the pinned files, and the check run on it by its source and tag.

import { tempFolder } from '../../support.mjs';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { LOADER, RELAY, SKILL } from '../kit-check/named-kit.mjs';
import { fakeKit, markModules, swap } from '../kit-check/support.mjs';
import { runDescribe, shippedProfile } from '../kit-profile/support.mjs';

export const TAG = 'v15';
export const DESCRIPTION = 'autopilot-kit.profile.json';
export const QUALITY = 'kit/.claude/skills/autopilot/references/quality.md';
export const RULE = 'Fix or known limit';

const STEPS = 'export const steps = {\n';
const HOST_STEP = "  'host-session': async () => ({ ok: true }),\n";
const SETTINGS = "const TOP = ['repository', ";
const PACE = "'pace', ";

export const withHostStep = (tree) => tree.edit(SKILL, (text) => swap(text, STEPS, `${STEPS}${HOST_STEP}`));
export const withPace = (tree) => tree.edit(LOADER, (text) => swap(text, SETTINGS, `${SETTINGS}${PACE}`));
export const withoutRule = (tree) => tree.edit(QUALITY, (text) => swap(text, RULE, 'Findings'));
export const withoutSteps = (names) => (tree) => tree.edit(SKILL, (text) => names.reduce((left, name) => swap(left, new RegExp(`^ {2}${name}(,|: .*)\\r?\\n`, 'm'), ''), text));

export const HOSTED = {
  name: 'Hosted sessions',
  sentence: 'For a program that hosts the sessions, never for an agent.',
  run: 'node scripts/autopilot/skill.mjs host-session <session id>',
  held: 'scripts/autopilot/skill.mjs: step host-session',
};

export const tempo = () => ({
  field: 'pace.tempo',
  kind: 'oneOf',
  default: 'steady',
  held: ['scripts/autopilot/config/load.mjs: command pace'],
  question: 'How fast should the team work?',
  choices: [{ value: 'steady', leads: 'A good pace for one computer.' }, { value: 'fast', leads: 'The work is done sooner and costs more.' }],
});

/** The description of the stand-in, a fresh copy changed by `change(description)`. */
export function description(change = () => {}) {
  const { install, capabilities, state } = shippedProfile();
  const own = { install, capabilities: { ...capabilities, longRuns: 'lacks' }, beyond: [{ ...HOSTED }], state, settings: [tempo()] };
  change(own);
  return own;
}

/** The stand-in at its tag: the pinned files without relay.mjs, with `parts`, the changes that give it its own step and setting, its modules marked, and `carried`, an object or a text, as its description; none for undefined. */
export function carryingKit({ carried = description(), parts = [withHostStep, withPace], change = () => {} } = {}) {
  const marker = join(tempFolder('kit-description-marker-'), 'marker');
  const kit = fakeKit(TAG, {
    change: (tree) => {
      tree.remove(RELAY);
      parts.forEach((part) => part(tree));
      if (carried !== undefined) tree.write(DESCRIPTION, typeof carried === 'string' ? carried : JSON.stringify(carried, null, 2));
      change(tree);
      markModules(tree, 'kit/scripts/', marker);
    },
  });
  return { ...kit, ran: () => existsSync(marker) };
}

export const describeAt = (source, tag = TAG, standIn = undefined) => runDescribe(['--from', source, '--ref', tag], standIn);
