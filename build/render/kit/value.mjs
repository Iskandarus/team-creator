// The `kit` value the templates read, worked out from the profile of the team's kit.

import { CAPABILITIES, LACKS, itemsOf } from '../../../setup/kit-check/profile/capabilities.mjs';

const SKILL = 'scripts/autopilot/skill.mjs';

/** The items of the default kit that a template's sentence names as they are, under the capability each belongs to and by the name its condition has: `kit.own.<name>`. */
const OWN = {
  config: { config: 'scripts/autopilot/config/load.mjs' },
  worktrees: { begin: `${SKILL}: step begin` },
  formCheck: { form: 'scripts/check-repo-form.mjs' },
  commitHooks: { commits: 'scripts/form/check-commit-messages.mjs' },
  board: { status: `${SKILL}: step status` },
  roadmap: { queue: 'scripts/autopilot/parallel/rows/queue.mjs' },
  review: { round: `${SKILL}: step round` },
  ownerQuestions: { ask: `${SKILL}: step ask` },
  testers: { testTake: `${SKILL}: step test-take` },
  journal: {
    log: `${SKILL}: step log`,
    decide: `${SKILL}: step decide`,
    analyze: '.claude/skills/analyze-autopilot/SKILL.md',
  },
  longRuns: { relay: 'scripts/autopilot/relay.mjs' },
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

const ownOf = (capabilities) => Object.assign({}, ...Object.entries(OWN).map(([key, named]) => {
  const items = itemsOf(capabilities[key]).map(({ item }) => item);
  return flags(Object.keys(named), (name) => items.includes(named[name]));
}));

/** What the templates read of the kit of `profile`, one `validProfile` read; `guides` are its documents of `docs/workflow/autopilot/`, `unwritten` the optional ones it has no reason for. */
export function kitOf({ capabilities, beyond }) {
  const kit = {
    has: flags(CAPABILITIES, (key) => capabilities[key] !== LACKS),
    lacks: flags(CAPABILITIES, (key) => capabilities[key] === LACKS),
    own: ownOf(capabilities),
    beyond,
  };
  const unwritten = Object.keys(OPTIONAL).filter((path) => !OPTIONAL[path](kit));
  return { ...kit, unwritten, guides: Object.keys(OPTIONAL).filter((path) => path.startsWith(GUIDES) && !unwritten.includes(path)) };
}
