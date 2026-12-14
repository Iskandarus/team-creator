// The `kit` value the templates read, worked out from the profile of the team's kit.

import { CAPABILITIES, LACKS, itemsOf } from '../../../setup/kit-check/profile/capabilities.mjs';

const SKILL = 'scripts/autopilot/skill.mjs';

/** The items of the default kit that a template's sentence names as they are, each by the name its condition has: `kit.own.<name>`. */
const OWN = {
  ask: `${SKILL}: step ask`,
  testTake: `${SKILL}: step test-take`,
  log: `${SKILL}: step log`,
  decide: `${SKILL}: step decide`,
  analyze: '.claude/skills/analyze-autopilot/SKILL.md',
  relay: 'scripts/autopilot/relay.mjs',
};

const GUIDES = 'docs/workflow/autopilot/';

/** The documents of a team only some kits give a reason for. */
const OPTIONAL = {
  [`${GUIDES}testers.md`]: ({ has }) => has.testers,
  [`${GUIDES}run-journal.md`]: ({ own }) => own.log,
  [`${GUIDES}relay.md`]: ({ own }) => own.relay,
  'docs/ops/service.md': ({ own }) => own.ask,
};

const flags = (names, holds) => Object.fromEntries(names.map((name) => [name, holds(name)]));

/** What the templates read of the kit of `profile`, one `validProfile` read; `guides` are its documents of `docs/workflow/autopilot/`, `unwritten` the optional ones it has no reason for. */
export function kitOf({ capabilities, beyond }) {
  const items = new Set(CAPABILITIES.flatMap((key) => itemsOf(capabilities[key])).map(({ item }) => item));
  const kit = {
    has: flags(CAPABILITIES, (key) => capabilities[key] !== LACKS),
    lacks: flags(CAPABILITIES, (key) => capabilities[key] === LACKS),
    own: flags(Object.keys(OWN), (name) => items.has(OWN[name])),
    beyond,
  };
  const unwritten = Object.keys(OPTIONAL).filter((path) => !OPTIONAL[path](kit));
  return { ...kit, unwritten, guides: Object.keys(OPTIONAL).filter((path) => path.startsWith(GUIDES) && !unwritten.includes(path)) };
}
