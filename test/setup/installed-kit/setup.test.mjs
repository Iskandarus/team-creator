import { INSTALLED, SPEC_KIT_SKILL, installerCalls, installerSetup } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { commitFiles, goProject, proposeOn } from '../../build/described-kit/support.mjs';
import { BRANCH, buildAway, exampleProfile, exampleSpec } from '../../build/example-kits/support.mjs';
import { exampleKit } from '../../build/example-kits/fixtures.mjs';
import { branchesOf, git, removeTempFolders } from '../../support.mjs';
import { ghCalls, lines, runSetup } from '../support.mjs';

after(removeTempFolders);

const PRESENT = "The kit is in the project already (.specify/integration.json): the setup installs nothing of it, and the owner updates it by the kit's own way.";
const GO = "which the setup runs only after the owner's go";
const TASKS = 'The kit keeps its tasks in templates/tasks-template.md: the owner adds these first tasks there, in this order:';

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
