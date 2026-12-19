import { INSTALLED, SPEC_KIT_SKILL, installerCalls, installerSetup } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { buildOn, commitFiles, goProject, proposeOn } from '../../build/described-kit/support.mjs';
import { BRANCH, buildAway, exampleProfile, exampleSpec } from '../../build/example-kits/support.mjs';
import { exampleKit } from '../../build/example-kits/fixtures.mjs';
import { branchesOf, git, removeTempFolders } from '../../support.mjs';
import { forkKit } from '../kit-check/named-kit.mjs';
import { OWN_BOARD, forkBoardSpec } from '../kit-board/support.mjs';
import { REGISTER, ghCalls, lines, runRegister, runSetup } from '../support.mjs';

after(removeTempFolders);

const PRESENT = "The kit is in the project already (.specify/integration.json): the setup installs nothing of it, and the owner updates it by the kit's own way.";
const GO = "which the setup runs only after the owner's go";
const TASKS = "The kit keeps its tasks in `templates/tasks-template.md` in the kit's repository: the owner adds these first tasks there, in this order:";

test('TC-installed-kit-04 a team on spec-kit, which main holds already, is built without its files and set up with nothing of it installed', async () => {
  const kit = exampleKit('spec-kit');
  const project = goProject();
  const { repo, origin } = project;
  commitFiles(repo, { ...INSTALLED['spec-kit'].files, ...SPEC_KIT_SKILL }, 'Install spec-kit');
  const spec = exampleSpec(exampleProfile('spec-kit', kit));

  const built = buildAway(repo, spec);
  const proposed = proposeOn(repo);

  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  const changed = git(['diff', '--name-only', 'main', BRANCH], repo).split('\n');
  assert.deepEqual(changed.filter((path) => path.startsWith('.specify/') || path.startsWith('.claude/skills/')), []);

  git(['merge', '-q', '--ff-only', BRANCH], repo);
  git(['branch', '-q', '-D', BRANCH], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  const main = git(['rev-parse', 'main'], repo);
  const fake = installerSetup();

  const run = await runSetup(repo, fake.env);

  assert.equal(run.status, 0, run.stderr);
  const said = lines(run.stdout);
  assert.ok(said.includes(PRESENT), run.stdout);
  assert.equal(`${run.stdout}${run.stderr}`.includes(GO), false, run.stdout);
  assert.deepEqual(installerCalls(fake.shimLog), []);
  assert.deepEqual([git(['rev-parse', 'main'], repo), git(['--git-dir', origin, 'rev-parse', 'main'], repo), branchesOf(repo)], [main, main, ['main']]);
  assert.deepEqual(ghCalls(fake.log).filter((call) => call.startsWith('pr create')), []);
  const at = said.indexOf(TASKS);
  assert.notEqual(at, -1, run.stdout);
  assert.deepEqual(said.slice(at + 1, at + 1 + spec.firstTasks.length), spec.firstTasks.map(({ title }, index) => `${index + 1}. ${title}`));
  assert.deepEqual(fake.left(), []);
});

const FORK_MARK = 'autopilot-fork/installed.json';
const FORK_PRESENT = `The kit is in the project already (${FORK_MARK}): the setup installs nothing of it, and the owner updates it by the kit's own way.`;
const noKitPr = (root) => `No kit pull request carries the project's registration in the autopilot service: \`node ${REGISTER} --target ${root}\` hands the owner its block and checks it.`;

test('TC-installed-kit-07 a fork that asks by the default step, which main holds already, is set up with the registration line right after the present line', async () => {
  const kit = forkKit();
  const { repo } = goProject();
  commitFiles(repo, { [FORK_MARK]: '{}\n' }, 'Install the fork');
  const spec = forkBoardSpec(kit);
  const built = buildOn(repo, { ...spec, kit: { ...spec.kit, profile: { ...spec.kit.profile, marks: [FORK_MARK] } } });
  assert.equal(built.status, 0, built.stderr);
  const proposed = proposeOn(repo);
  assert.equal(proposed.status, 0, proposed.stderr);
  git(['merge', '-q', '--ff-only', BRANCH], repo);
  git(['branch', '-q', '-D', BRANCH], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  const fake = installerSetup();

  const run = await runSetup(repo, fake.env);

  assert.equal(run.status, 0, run.stderr);
  const said = lines(run.stdout);
  assert.ok(said.includes(OWN_BOARD), run.stdout);
  const at = said.indexOf(FORK_PRESENT);
  assert.notEqual(at, -1, run.stdout);
  assert.equal(said[at + 1], noKitPr(git(['rev-parse', '--show-toplevel'], repo)), run.stdout);
  assert.deepEqual(ghCalls(fake.log).filter((call) => call.startsWith('pr create')), []);

  const registered = await runRegister(repo, fake.env);

  assert.equal(lines(registered.stdout)[0], 'Register csvtidy in the autopilot service:', registered.stdout);
});

test('TC-kit-task-line-05 the setup of a team on spec-kit prints its first tasks under the line that names the task file as a file of the kit\'s repository, and no line names it as a file of the project', async () => {
  const kit = exampleKit('spec-kit');
  const { repo } = goProject();
  commitFiles(repo, { ...INSTALLED['spec-kit'].files, ...SPEC_KIT_SKILL }, 'Install spec-kit');
  const spec = exampleSpec(exampleProfile('spec-kit', kit));
  assert.equal(buildAway(repo, spec).status, 0);
  assert.equal(proposeOn(repo).status, 0);
  git(['merge', '-q', '--ff-only', BRANCH], repo);
  git(['branch', '-q', '-D', BRANCH], repo);
  git(['push', '-q', 'origin', 'main'], repo);

  const run = await runSetup(repo, installerSetup().env);

  assert.equal(run.status, 0, run.stderr);
  const said = lines(run.stdout);
  const at = said.indexOf(TASKS);
  assert.notEqual(at, -1, run.stdout);
  assert.deepEqual(said.slice(at + 1, at + 1 + spec.firstTasks.length), spec.firstTasks.map(({ title }, index) => `${index + 1}. ${title}`));
  assert.deepEqual(said.filter((line) => line.includes('templates/tasks-template.md') && !line.includes("in the kit's repository")), []);
  assert.equal(said.some((line) => line.startsWith('Filed ') && line.includes('first task')), false, run.stdout);
});
