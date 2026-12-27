import { CONFIG, TEAM_RECORD, WORKFLOW, configAt, goCli, knows, modelOf, paragraph } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { pinnedKitSource, removeTempFolders } from '../../support.mjs';
import { EDIT_BRANCH, bulletsUnder, editSpec, git, recordAt, sectionText, shown } from '../../edit/support.mjs';
import { copyOf, teamOn } from '../../setup/kit-version/support.mjs';
import { changedOn } from '../described-kit/support.mjs';
import { buildAt, proposeAt } from '../kit-version/support.mjs';

after(removeTempFolders);

const CORE = '.claude/agents/core.md';
const EDITED = 'Files the project edited, kept as they are';
const onOpus = goCli({ core: { model: 'opus' } });

let made;

/** A copy of the merged team on the pinned kit whose `core` has the model opus. */
const pinnedTeam = () => copyOf(made ??= teamOn(pinnedKitSource(), onOpus));

/** The edit of `team` to `spec`, built and proposed: the paths it changes and its pull request. */
function edited({ repo, kit }, spec) {
  const built = buildAt(repo, spec, kit.url);
  assert.equal(built.status, 0, built.stderr);
  const proposed = proposeAt(repo, kit.url);
  assert.equal(proposed.status, 0, proposed.stderr);
  assert.equal(JSON.parse(proposed.stdout.split('\n')[0]).form, 'clean');
  return { changed: changedOn(repo, EDIT_BRANCH), body: proposed.pulls[0].body };
}

const recordedCore = (repo) => {
  const { model, tier } = recordAt(repo, EDIT_BRANCH).spec.roles.core;
  return { model, tier };
};

const textOn = (repo, path) => shown(repo, EDIT_BRANCH, path).toString('utf8');

test('TC-role-tier-06 an edit from the model opus to the tier strong changes the workflow document and the record alone', () => {
  const team = pinnedTeam();

  const { changed } = edited(team, goCli({ core: { tier: 'strong' } }));

  assert.deepEqual(changed, [TEAM_RECORD, WORKFLOW]);
  assert.deepEqual(recordedCore(team.repo), { model: undefined, tier: 'strong' });
  assert.ok(textOn(team.repo, WORKFLOW).split('\n').includes(paragraph('`core` on `opus`')));
});

test('TC-role-tier-06 on a kit that reads the tier the configuration gets it in place of the model', () => {
  const team = teamOn(knows(), onOpus);

  const { changed } = edited(team, goCli({ core: { tier: 'strong' } }));

  assert.deepEqual(changed, [TEAM_RECORD, CONFIG, WORKFLOW]);
  const [before, after] = ['main', EDIT_BRANCH].map((ref) => configAt(team.repo, ref));
  const { model, ...core } = before.roles.core;
  assert.equal(model, 'opus');
  assert.deepEqual(after, { ...before, roles: { ...before.roles, core: { ...core, tier: 'strong' } } });
});

test('TC-role-tier-06 an edit that only adds a role keeps the model of core and has no paragraph', () => {
  const team = pinnedTeam();

  edited(team, editSpec(onOpus));

  assert.deepEqual(recordedCore(team.repo), { model: 'opus', tier: undefined });
  const { core, web } = configAt(team.repo, EDIT_BRANCH).roles;
  assert.deepEqual([core.model, web.model], ['opus', 'sonnet']);
  assert.ok(!textOn(team.repo, WORKFLOW).includes('An author starts on'));
});

test('TC-role-tier-06 an agent file the project changed keeps its bytes, and the pull request names it', () => {
  const team = pinnedTeam();
  const file = join(team.repo, CORE);
  const kept = readFileSync(file, 'utf8').replace('model: opus', 'model: sonnet');
  assert.equal(modelOf(kept), 'sonnet');
  writeFileSync(file, kept);
  git(['commit', '-q', '-am', 'Run core on sonnet'], team.repo);

  const { body } = edited(team, goCli({ core: { tier: 'light' } }));

  assert.equal(textOn(team.repo, CORE), kept);
  assert.deepEqual(bulletsUnder(body, EDITED), [CORE]);
  assert.ok(sectionText(body, EDITED).includes('The changes to the opening of the file were not applied.'), body);
});
