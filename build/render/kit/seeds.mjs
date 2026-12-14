// The files of a team a kit ships as seeds: the pull request and issue templates and the format of the test cases, from the kit's own seed when the team's kit works as the default one does, else in the creator's version.

import { readFileSync } from 'node:fs';
import { SEED_LEVELS, SEED_OWNER } from '../../../setup/kit-check/contract.mjs';
import { SpecError } from '../../spec/fields.mjs';
import { renderFile } from '../template.mjs';

const KIT = new URL('../../../.kit/kit/', import.meta.url);

export const TEST_CASES = 'docs/workflow/test-cases.md';
const PULL_REQUEST = '.github/pull_request_template.md';
const TASK = '.github/ISSUE_TEMPLATE/task.md';
const ISSUES = [TASK, '.github/ISSUE_TEMPLATE/bug.md', '.github/ISSUE_TEMPLATE/config.yml'];

export const KIT_SEEDS = [PULL_REQUEST, ...ISSUES];

const READY_TICKS = 'The Lead ticks each item. `ready` refuses a description that still has an unticked item.';
const LEAD_TICKS = 'The Lead ticks each item before it asks the owner to merge.';
const FOR_THE_ROADMAP = 'about: A piece of work for the roadmap';
const A_PIECE = 'about: A piece of work';

const OWNED = 'The project owns this file and edits it freely, for example to add a device level when a tester joins the team.';
const NO_LEVELS = '  - This project has no device level: every case is `unit` or `integration`.';

/** The text of the seed at `path` of the creator's pinned kit, with LF line ends. */
export const pinnedSeed = (path) => readFileSync(new URL(path, KIT), 'utf8').replace(/\r\n/g, '\n');

function deviceLevels({ testers, kit }) {
  const noTest = kit.own.ready ? "It needs no test; `ready` does not ask for one, and the tester's report is its evidence." : "It needs no test: the tester's report is its evidence.";
  const levels = testers.map(({ level, name, duties }) => `  - \`${level}\`: checked by \`${name}\`, ${duties}. ${noTest}`);
  return levels.length > 0 ? levels.join('\n') : NO_LEVELS;
}

function fromSeed(text, levels) {
  if (!SEED_LEVELS.test(text) || !SEED_OWNER.test(text)) throw new SpecError(`kit ${TEST_CASES}: the line of the device levels or of the seed has moved, and nothing was written.`);
  return text.replace(SEED_OWNER, OWNED).replace(SEED_LEVELS, () => levels);
}

/** Those files for the team of `context`, the kit's own seeds read by `seed`. */
export function seededFiles(context, seed) {
  const { kit } = context;
  const takesSeeds = kit.own.ready && kit.inIssues;
  const isFromKit = (path) => takesSeeds && kit.seeds.includes(path);
  const template = (path) => (isFromKit(path) ? seed : pinnedSeed)(path);
  const levels = deviceLevels(context);
  const files = new Map([
    [TEST_CASES, isFromKit(TEST_CASES) ? fromSeed(seed(TEST_CASES), levels) : renderFile('workflow/test-cases.md', { ...context, deviceLevels: levels })],
    [PULL_REQUEST, kit.own.ready ? template(PULL_REQUEST) : template(PULL_REQUEST).replace(READY_TICKS, LEAD_TICKS)],
  ]);
  if (!kit.inIssues) return files;
  for (const path of ISSUES) files.set(path, template(path));
  if (kit.lacks.roadmap) files.set(TASK, files.get(TASK).replace(FOR_THE_ROADMAP, A_PIECE));
  return files;
}
