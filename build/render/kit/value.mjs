// The `kit` value the templates read, worked out from the profile of the team's kit.

import { CAPABILITIES, LACKS, UX_RULES, itemsOf } from '../../../setup/kit-check/profile/capabilities.mjs';
import { atProjectPaths } from '../../../setup/kit-check/profile/project/into.mjs';
import { uxValues } from '../ux/settings.mjs';
import { arePlain, exactLines, standsInProject } from './form-check.mjs';
import { IN_REPOSITORY, hasDefaultStates, leadsPart, moreOf, othersOf, statesOf, taskWords } from './named.mjs';

const SKILL = 'scripts/autopilot/skill.mjs';

/** The items of the default kit that a template's sentence names as they are, under the capability each belongs to and by the name its condition has: `kit.own.<name>`; the first of each tells whether the kit has the capability as the default kit does. */
const OWN = {
  start: {
    skill: '.claude/skills/autopilot/SKILL.md',
    steps: SKILL,
    start: `${SKILL}: step start`,
    baseline: `${SKILL}: step baseline`,
    open: `${SKILL}: step begin`,
    doneHere: `${SKILL}: step done-here`,
  },
  tasks: { ready: `${SKILL}: step ready` },
  config: { config: 'scripts/autopilot/config/load.mjs' },
  worktrees: { begin: `${SKILL}: step begin` },
  formCheck: { form: 'scripts/check-repo-form.mjs' },
  commitHooks: {
    commits: 'scripts/form/check-commit-messages.mjs',
    hooks: '.githooks/',
  },
  board: { status: `${SKILL}: step status` },
  roadmap: { queue: 'scripts/autopilot/parallel/rows/queue.mjs' },
  review: {
    round: `${SKILL}: step round`,
    limits: '.claude/skills/autopilot/references/quality.md: text Fix or known limit',
  },
  ownerQuestions: { ask: `${SKILL}: step ask` },
  testers: { testTake: `${SKILL}: step test-take` },
  journal: {
    log: `${SKILL}: step log`,
    decide: `${SKILL}: step decide`,
    archive: 'scripts/autopilot/run/decisions/archive.mjs',
    leftovers: 'scripts/autopilot/leftovers/leftovers.mjs',
    analyze: '.claude/skills/analyze-autopilot/SKILL.md',
  },
  cloudChecks: { cloud: 'scripts/autopilot/checks/remote/section.mjs' },
  longRuns: { relay: 'scripts/autopilot/relay.mjs' },
};

const LOCKED_UPDATE = 'scripts/autopilot/kit/kit.mjs: command update';

const GUIDES = 'docs/workflow/autopilot/';

/** The documents of a team only some kits give a reason for. */
const OPTIONAL = {
  [`${GUIDES}testers.md`]: ({ has }) => has.testers,
  [`${GUIDES}run-journal.md`]: ({ own }) => own.log,
  [`${GUIDES}relay.md`]: ({ own }) => own.relay,
  'docs/ops/service.md': ({ own }) => own.ask,
};

const pathsOf = (items) => Object.fromEntries(Object.entries(items).map(([name, { path }]) => [name, path]));

/** The paths of the UX rules of a kit in the project, those of its parts and of its ways to check a platform by their names; null when it declares none. */
function uxRulesOf({ [UX_RULES]: rules }) {
  if (rules === undefined) return null;
  return { skill: rules.skill.path, parts: pathsOf(rules.parts), platforms: pathsOf(rules.platforms ?? {}) };
}

const flags = (names, holds) => Object.fromEntries(names.map((name) => [name, holds(name)]));

function ownOf(capabilities) {
  const own = Object.assign({}, ...Object.entries(OWN).map(([key, named]) => {
    const items = itemsOf(capabilities[key]).map(({ item }) => item);
    return flags(Object.keys(named), (name) => items.includes(named[name]));
  }));
  return { ...own, status: own.status && hasDefaultStates(capabilities.board) };
}

const DEFAULT_FORM_LINE = `node ${OWN.formCheck.form}`;

const isDefaultFormLine = (run) => run === DEFAULT_FORM_LINE || (run.startsWith(`${DEFAULT_FORM_LINE} `) && arePlain(run.split(' ')));

const isOthersFormCheck = ({ held }) => held.item !== OWN.formCheck.form;

const isOwn = (key, own) => key in OWN && own[Object.keys(OWN[key])[0]];

/** What a team's files read of the kit of `profile`, one `validProfile` read, its items at their paths in the project; `guides` are its documents of `docs/workflow/autopilot/`, `unwritten` the optional ones it has no reason for, `formChecks` the lines of a form check of its own the team may run, `formChecksAsked` those of its form check the settings leave out, `roadmapServer` whether the team has the server of the default kit's roadmap, `seeds` the paths of the seeds it puts in the project, `locksFiles` whether its update is the default kit's, which refuses over a file that differs from the lock, `namesRepository` whether a document names a file as one of the kit's repository, `readsTier` whether its loader reads the tier of a role, `uxRules` the files of its UX rules, null for a kit that declares none or whose files do not stand in the project, `uxValues` the fields of its configuration that take the UX answers. */
export function kitOf(profile) {
  const { capabilities, beyond, install } = atProjectPaths(profile);
  const own = ownOf(capabilities);
  const inProject = standsInProject(install);
  const others = Object.fromEntries(CAPABILITIES.map((key) => [key, isOwn(key, own) ? '' : othersOf(capabilities[key], inProject)]));
  const more = moreOf(capabilities, CAPABILITIES.filter((key) => isOwn(key, own)), inProject);
  const words = taskWords(capabilities.tasks, others.tasks);
  const formCheck = capabilities.formCheck === LACKS ? [] : capabilities.formCheck.commands;
  const formChecks = exactLines(formCheck.filter(isOthersFormCheck), install);
  const isAllowed = (run) => formChecks.includes(run) || (inProject && own.form && isDefaultFormLine(run));
  const kit = {
    ...words,
    ...leadsPart(words, capabilities, others, inProject),
    states: statesOf(capabilities.board),
    parts: [others.longRuns, others.journal, others.cloudChecks].some(Boolean),
    others,
    more,
    hasExtras: more.length + beyond.length > 0,
    has: flags(CAPABILITIES, (key) => capabilities[key] !== LACKS),
    lacks: flags(CAPABILITIES, (key) => capabilities[key] === LACKS),
    own,
    beyond,
    roadmapServer: own.queue && own.ask,
    inProject,
    locksFiles: inProject && itemsOf(capabilities.update).some(({ item }) => item === LOCKED_UPDATE),
    source: profile.source,
    pin: profile.pin.tag ?? profile.pin.commit,
    namesRepository: [...Object.values(others), ...more.map(({ names }) => names)].some((text) => text.includes(IN_REPOSITORY)),
    formChecks,
    formChecksAsked: [...new Set(formCheck.map(({ run }) => run))].filter((run) => !isAllowed(run)),
    readsTier: capabilities.config.roleTier !== undefined,
    uxRules: inProject ? uxRulesOf(capabilities) : null,
    uxValues: uxValues(profile),
    seeds: inProject ? install.seeds.map(({ path }) => path) : [],
  };
  const unwritten = Object.keys(OPTIONAL).filter((path) => !OPTIONAL[path](kit));
  return { ...kit, unwritten, guides: Object.keys(OPTIONAL).filter((path) => path.startsWith(GUIDES) && !unwritten.includes(path)) };
}
