import { TEAM_RECORD, WORKFLOW, agentModel, configIn, full, paragraph, textIn, withoutParagraph } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { CLONE, emptyRepo, filesUnder, removeTempFolders, runBuild } from '../../support.mjs';

after(removeTempFolders);

const TIERS = { core: { tier: 'strong' }, docs: { model: undefined, tier: 'light' }, 'qa-desktop': { tier: 'strong' } };
const MODELS = { core: { model: 'opus' }, docs: { model: 'haiku' }, 'qa-desktop': { model: 'opus' } };
const PARAGRAPH = paragraph('`core` on `opus` and `docs` on `haiku`');

function builtTeam(changes) {
  const repo = emptyRepo();
  const built = runBuild(full(changes), repo);
  assert.equal(built.status, 0, built.stderr);
  return repo;
}

const textsOf = (repo) => new Map(filesUnder(repo, ['.git']).map((path) => [path, textIn(repo, path)]));

test('TC-role-tier-01 the agents, the configuration and the table of the testers have the models of the tiers', () => {
  const repo = builtTeam(TIERS);
  const { core, docs } = configIn(repo).roles;

  assert.deepEqual(['core', 'docs', 'qa-desktop'].map((name) => agentModel(repo, name)), ['opus', 'haiku', 'opus']);
  assert.deepEqual(core, { folders: ['cmd/', 'internal/'], description: full().roles.core.description, model: 'opus', review: 'reviewer' });
  assert.equal(docs.model, 'haiku');
  assert.deepEqual([core, docs].flatMap(Object.keys).filter((key) => ['tier', 'work'].includes(key)), []);
  assert.ok(textIn(repo, WORKFLOW).split('\n').includes('| `qa-desktop` | `opus` | `medium` |'));
});

test('TC-role-tier-01 beside the same team with models only the record and the paragraph of the workflow document differ', () => {
  const [tiers, models] = [TIERS, MODELS].map((changes) => textsOf(builtTeam(changes)));

  assert.deepEqual([...tiers.keys()], [...models.keys()]);
  assert.deepEqual([...tiers.keys()].filter((path) => tiers.get(path) !== models.get(path)), [TEAM_RECORD, WORKFLOW]);
  assert.equal(withoutParagraph(tiers.get(WORKFLOW), PARAGRAPH), models.get(WORKFLOW));
});

test('TC-role-tier-01 the tier main is sonnet and has the paragraph too', () => {
  const repo = builtTeam({ core: { tier: 'main' } });

  assert.equal(agentModel(repo, 'core'), 'sonnet');
  assert.equal(configIn(repo).roles.core.model, 'sonnet');
  assert.ok(textIn(repo, WORKFLOW).split('\n').includes(paragraph('`core` on `sonnet`')));
});

test('TC-role-tier-01 a tier of the tester alone gives no paragraph', () => {
  const repo = builtTeam({ 'qa-desktop': { tier: 'light' } });

  assert.equal(agentModel(repo, 'qa-desktop'), 'haiku');
  assert.ok(!textIn(repo, WORKFLOW).includes('An author starts on'));
});

test('TC-role-tier-01 a tier and a model stand on one line only in one file of the targets', () => {
  const files = ['build', 'edit', 'setup', 'compare', 'templates'].flatMap((folder) => filesUnder(join(CLONE, folder)).map((path) => `${folder}/${path}`));
  const isMapped = (line) => /\b(light|main|strong)\b/.test(line) && /haiku|sonnet|opus/.test(line);
  const mapping = files.filter((path) => readFileSync(join(CLONE, path), 'utf8').split('\n').some(isMapped));

  assert.equal(mapping.length, 1, mapping.join(', '));
  assert.ok(mapping[0].startsWith('build/render/targets/'), mapping[0]);
});
