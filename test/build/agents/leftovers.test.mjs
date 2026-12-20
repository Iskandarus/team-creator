import { agentsOf, defaultTeams, goCli, headingsOf, isAgent, pathOf, timesIn, withTester } from './support.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmdirSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { shippedProfile } from '../../../setup/kit-check/profile/shipped.mjs';
import { shippedProfile as rawProfile } from '../../setup/kit-profile/support.mjs';
import { KIT, removeTempFolders, sectionOf, tempFolder } from '../../support.mjs';
import { loop } from '../kit-profile/own-words/support.mjs';
import { differing, profileWith, profileWithout, teamOn } from '../kit-profile/support.mjs';

after(removeTempFolders);

const SCRIPT = 'scripts/autopilot/leftovers/leftovers.mjs';
const HEADING = 'Temporary files';
const REFUSED = 'Name each path `done` left as refused in the hand-back, and in a Failure block.';
const DONE = `node ${SCRIPT} done "<path>"`;
const USUAL = 'Usually these are the QA folder or clone, a throwaway project with its APPDATA and home folders, the transcript folder a throwaway Claude Code session left under `~/.claude/projects/`, and evidence for the owner, added with `--keep "<why>"`.';
const BASH = { reviewer: 'and for the checks and the ledger named below', 'test-designer': 'git reads (`git log`, `git show`, `git grep`) and the ledger named below only' };

const addFor = (project) => `node ${SCRIPT} add "<path>" --holder <session> --agent "<role task>" --project ${project} --why "<what for>"`;
const bodyFor = (project, place, usual = '') => `Record each file or folder you make outside ${place} at once: \`${addFor(project)}\`.${usual} ${usual === '' ? 'Remove it' : 'Remove each one added without `--keep`'} after the work, then close it: \`${DONE}\`. ${REFUSED}`;
const bodyOf = (text) => sectionOf(text, HEADING).split('\n').slice(1).join('\n').trim();

test('TC-leftovers-ledger-01 every agent records its leftovers in the ledger under the name of the repository, right before Failure', () => {
  let seen = 0;
  const projects = new Map();
  for (const { path, spec, team } of defaultTeams()) {
    const project = spec.project.repository.split('/').at(-1);
    projects.set(path, project);
    for (const [name, text] of agentsOf(team)) {
      seen += 1;
      const headings = headingsOf(text);
      assert.deepEqual(headings.filter((heading) => heading === HEADING), [HEADING], `${path} ${name}`);
      assert.equal(headings[headings.indexOf('Failure') - 1], HEADING, `${path} ${name}`);
      const tester = spec.testers.some((member) => member.name === name);
      const expected = tester ? bodyFor(project, 'your scratchpad', ` ${USUAL}`) : bodyFor(project, "your scratchpad and the task's worktree");
      assert.equal(bodyOf(text), expected, `${path} ${name}`);
      if (BASH[name]) assert.equal(timesIn(text, BASH[name]), 1, `${path} ${name}`);
    }
    assert.ok(!team.get('.claude/settings.json').includes('leftovers'), path);
  }
  assert.equal(seen, 69);
  assert.equal(projects.get('specs/go-cli.json'), 'csvtidy');
  assert.equal(projects.get('specs/worked-example.json'), 'tg-resource-manager');
});

/** Runs `line` of an agent's file with the pinned kit's script and the ledger in `ledger`, its placeholders filled from `values`; answers the JSON it printed. */
function runLine(line, values, ledger) {
  const words = [...line.matchAll(/"([^"]*)"|(\S+)/g)].map(([, quoted, plain]) => quoted ?? plain).map((word) => values[word] ?? word);
  const [program, ...args] = words;
  assert.equal(program, 'node');
  const run = spawnSync(process.execPath, args, { cwd: KIT, env: { ...process.env, AUTOPILOT_RESOURCES_DIR: ledger }, encoding: 'utf8', windowsHide: true });
  assert.equal(run.stderr, '');
  return JSON.parse(run.stdout);
}

test('TC-leftovers-ledger-02 the two commands of an agent work as written with the pinned kit', () => {
  const ledger = tempFolder('ledger-');
  const path = join(tempFolder('leftover-'), 'probe');
  mkdirSync(path);
  const entries = () => JSON.parse(readFileSync(join(ledger, 'leftovers.json'), 'utf8'));
  const lines = [...bodyOf(agentsOf(teamOn(goCli(), shippedProfile())).get('core')).matchAll(/`(node [^`]+)`/g)].map(([, line]) => line);
  const values = { '<path>': path, '<session>': 's1', '<role task>': 'core task', '<what for>': 'a probe' };
  const [add, done] = lines.map((line) => () => runLine(line, values, ledger));
  assert.equal(lines.length, 2);

  assert.deepEqual(add(), { ok: true, added: path });
  const [{ project, state, holder, agent, why }] = entries();
  assert.deepEqual({ project, state, holder, agent, why }, { project: 'csvtidy', state: 'in use', holder: 's1', agent: 'core task', why: 'a probe' });

  assert.deepEqual(done(), { ok: false, left: path, reason: 'still on disk: the removal was refused or not done' });
  assert.deepEqual(entries().map((entry) => entry.state), ['refused']);

  rmdirSync(path);
  assert.deepEqual(done(), { ok: true, removed: path });
  assert.deepEqual(entries(), []);
});

test('TC-leftovers-ledger-03 the testers alone are told what their usual leftovers are', () => {
  const [{ team }] = defaultTeams().filter(({ path }) => path === 'specs/worked-example.json');
  const agents = agentsOf(team);

  assert.equal(agents.size, 10);
  for (const name of ['qa-desktop', 'qa-mobile']) assert.equal(timesIn(agents.get(name), USUAL), 1, name);
  assert.deepEqual([...agents].filter(([, text]) => /APPDATA|--keep/.test(text)).map(([name]) => name).sort(), ['qa-desktop', 'qa-mobile']);
});

function journalWithoutLedger() {
  const { journal } = rawProfile().capabilities;
  return profileWith({ capabilities: { journal: { ...journal, files: journal.files.filter((path) => path !== SCRIPT) } } });
}

const KITS = { '(a) whose journal does not name it': journalWithoutLedger, '(b) without a journal': () => profileWithout(['journal']), '(c) with the core alone': loop };

for (const [kit, profile] of Object.entries(KITS)) {
  test(`TC-leftovers-ledger-04 no file of a team names the ledger on a kit ${kit}`, () => {
    const team = teamOn(withTester(), profile());

    assert.deepEqual([...team].filter(([, text]) => ['leftovers', HEADING, 'the ledger'].some((name) => text.includes(name))).map(([path]) => path), []);
    if (!kit.startsWith('(a)')) return;
    const usual = teamOn(withTester(), shippedProfile());
    assert.deepEqual(differing(team, usual), [...usual.keys()].filter(isAgent));
  });
}

test('TC-leftovers-ledger-04 (d) a team without worktrees records what it makes outside the main checkout', () => {
  const team = teamOn(withTester(), profileWithout(['worktrees']));

  assert.equal(bodyOf(team.get(pathOf('core'))), bodyFor('csvtidy', 'your scratchpad and the main checkout'));
  assert.deepEqual([...team].filter(([, text]) => text.includes('worktree')).map(([path]) => path), ['autopilot.config.json']);
});
