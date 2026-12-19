// The setup of a kit that keeps its tasks in a file of its own and names the line of a task there: its spec, the commits of its branch and a second run held to changing nothing.

import { git } from '../../support.mjs';
import assert from 'node:assert/strict';
import { commitFiles, specOn } from '../../build/described-kit/support.mjs';
import { statusOf } from '../kit-check/named-kit.mjs';
import { heldState } from '../copied-kit/support.mjs';
import { BRANCH } from '../named-kit/support.mjs';
import { ghCalls, lines, runSetup } from '../support.mjs';

export const ENTRY = '- [ ] {title}';
export const TASK_LINE = 'The kit keeps its tasks in tasks.md: the owner adds these first tasks there, in this order:';
export const FILED_LINE = "Filed the 3 first tasks in tasks.md on creator/setup-kit, in the owner's order.";
export const LOCK_SENTENCE = 'The first tasks of the team are appended to `tasks.md` in a commit of their own, so it differs from its hash in the lock by those lines.';

/** The tasks of the loop profile with the entry line `entry`. */
export const listedTasks = (entry = ENTRY) => ({ files: ['tasks.md'], words: { done: '[x]' }, entry });

/** The loop spec on `kit` whose task list names `ENTRY`, with `changes` over the loop profile and `capabilities` over its own. */
export const entrySpec = (kit, { capabilities = {}, ...changes } = {}) => specOn(kit, { ...changes, capabilities: { tasks: listedTasks(), ...capabilities } });

/** The subjects of the commits of the setup branch of `repo` over main, the oldest first. */
export const subjectsOn = (repo) => git(['log', '--reverse', '--format=%s', `main..${BRANCH}`], repo).split('\n').filter(Boolean);

/** Makes `git add` of the kit's task file `path` fail in `repo` once it holds a first task, after the kit commit, by a required filter of the owner. */
export function refuseFirstTasks(repo, path) {
  commitFiles(repo, { '.gitattributes': `${path} filter=no-tasks\n` }, 'Filter the task list');
  git(['config', 'filter.no-tasks.clean', "awk '/Read a CSV/ { exit 1 } { print }'"], repo);
  git(['config', 'filter.no-tasks.smudge', 'cat'], repo);
  git(['config', 'filter.no-tasks.required', 'true'], repo);
}

const LATER_CALLS = ['pr create', 'issue create', 'label', 'project'];

/** Runs the setup again on `project` with the stand-in `fake` and holds it to changing nothing and asking gh for nothing it would write; answers what it printed. */
export async function assertSecondRunChangesNothing(project, fake) {
  const before = heldState(project);
  const calls = ghCalls(fake.log).length;

  const run = await runSetup(project.repo, fake.env);

  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(heldState(project), before);
  assert.equal(statusOf(project.repo), '');
  const later = ghCalls(fake.log).slice(calls);
  assert.deepEqual(later.filter((call) => LATER_CALLS.some((name) => call.startsWith(name))), [], later.join('\n'));
  assert.deepEqual(fake.left(), []);
  return lines(run.stdout);
}
