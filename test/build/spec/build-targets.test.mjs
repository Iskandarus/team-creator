// The build targets, the lowest privacy level and the budget of a team spec: what is read, what is refused, and that no level reaches a rendered file.

import { emptyRepo, git, commonDir, removeTempFolders, runBuild, specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { teamFiles } from '../../../build/render/files.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';
import { rawWithTester } from '../agents/support.mjs';
import { recordedHashes } from '../kit-profile/default-team.mjs';
import { sha256 } from '../targets/support.mjs';

after(removeTempFolders);

const GO_CLI = 'specs/go-cli.json';
const CONFIG = 'autopilot.config.json';
const NEW_FIELDS = ['targets', 'privacy', 'providerPrivacy', 'budget'];
const LEVELS = 'open, noTraining, noStoring, localOnly';

const MADE_UP = {
  guard: { privacy: true, raised: true, budget: true, providerLevel: 'localOnly' },
  fixed: { privacy: false, raised: false, budget: false, providerLevel: 'noTraining' },
  plain: { privacy: true, raised: false, budget: false, providerLevel: 'localOnly' },
};

const BUDGET = { currency: 'USD', task: { money: 5, planShare: 10 }, day: { money: 20 } };

const read = (raw) => validSpec(raw, { targets: MADE_UP });
const hashesOf = (files) => Object.fromEntries([...files].map(([path, text]) => [path, sha256(text)]));
const goCli = (parts = {}) => ({ ...specOf('go-cli'), ...parts });
const guarded = (parts = {}) => goCli({ targets: ['guard'], ...parts });
const withCore = (core, parts = {}) => {
  const spec = guarded(parts);
  return { ...spec, roles: { ...spec.roles, core: { ...spec.roles.core, ...core } } };
};
const PATH = { name: 'the parser', paths: ['internal/parse/'] };
const withPath = (path, parts = {}) => guarded({ securityPaths: [{ ...PATH, ...path }], ...parts });
const refusal = (line) => ({ message: `team spec: ${line}.` });

test('TC-spec-targets-privacy-budget-01 go-cli with no targets and with claude-code renders the recorded files and reads no new field', () => {
  assert.deepEqual(Object.keys(read(goCli())).filter((key) => NEW_FIELDS.includes(key)), []);
  for (const parts of [{}, { targets: ['claude-code'] }]) {
    const files = teamFiles(read(goCli(parts)), { aside: true });
    assert.deepEqual(hashesOf(files), recordedHashes()[GO_CLI], JSON.stringify(parts));
  }
});

test('TC-spec-targets-privacy-budget-02 the levels and the budget are read as given and no level reaches a rendered file', () => {
  const raw = withCore({ privacy: 'localOnly' }, { privacy: 'noStoring', budget: BUDGET, securityPaths: [{ ...PATH, privacy: 'noStoring' }] });
  const spec = read(raw);

  assert.deepEqual([spec.targets, spec.privacy, spec.roles.find(({ name }) => name === 'core').privacy, spec.securityPaths, spec.budget], [['guard'], 'noStoring', 'localOnly', [{ ...PATH, privacy: 'noStoring' }], BUDGET]);
  const files = teamFiles(spec);
  assert.deepEqual(JSON.parse(files.get(CONFIG)).securityPaths, [PATH]);
  assert.deepEqual([...files], [...teamFiles(read(goCli({ securityPaths: [PATH] })))]);

  const budgets = [{ currency: 'EUR', task: { money: 0.5 }, day: { money: 20 } }, { task: { planShare: 1 }, day: { planShare: 100 } }, BUDGET];
  for (const budget of budgets) assert.deepEqual(read(guarded({ budget })).budget, budget);
});

test('TC-spec-targets-privacy-budget-03 a wrong targets or budget is refused with the field and the problem', () => {
  const list = 'must be a list that is not empty';
  const money = (value) => ({ budget: { currency: 'USD', task: { money: value }, day: { money: 1 } } });
  const share = (value) => ({ budget: { task: { planShare: value }, day: { planShare: 1 } } });
  const amount = 'budget.task.money must be a number above 0';
  const percent = 'budget.task.planShare must be a whole number from 1 to 100';
  const examples = [
    [{ targets: [] }, `targets ${list}`],
    [{ targets: 'claude-code' }, `targets ${list}`],
    [{ targets: ['claude-code', 'claude-code'] }, 'targets[1] repeats a target'],
    [{ targets: ['other'] }, 'targets[0] must be one of claude-code, guard, fixed, plain'],
    [{ budget: { task: {}, day: { planShare: 1 } } }, 'budget.task must name money, planShare or both'],
    [{ budget: { task: { planShare: 1 } } }, 'budget.day is missing'],
    [money(0), amount],
    [money(-1), amount],
    [money('5'), amount],
    [share(0), percent],
    [share(101), percent],
    [share(2.5), percent],
    [{ budget: { task: { money: 5 }, day: { money: 20 } } }, 'budget.currency is missing'],
    [{ budget: { currency: 'USD', task: { planShare: 5 }, day: { planShare: 20 } } }, 'budget.currency stands with no money in the budget'],
    [{ budget: { ...BUDGET, currency: 'usd' } }, 'budget.currency must be three capital letters, as USD'],
    [{ budget: { ...BUDGET, price: 3 } }, 'budget.price is not a field'],
  ];
  for (const [parts, line] of examples) assert.throws(() => read(guarded(parts)), refusal(line), JSON.stringify(parts));
});

test('TC-spec-targets-privacy-budget-04 a wrong privacy level is refused and never read as open', () => {
  const level = { privacy: 'noStoring' };
  const named = (field) => `${field} must be one of ${LEVELS}`;
  const lower = (field) => `${field} is noTraining, below noStoring, the privacy of the project`;
  const examples = [
    ...['public', 'NoStoring', 3, ''].map((privacy) => [guarded({ privacy }), named('privacy')]),
    [withCore({ privacy: 'noTraining' }, level), lower('roles.core.privacy')],
    [withPath({ privacy: 'noTraining' }, level), lower('securityPaths[0].privacy')],
    [withCore({ privacy: 'public' }, level), named('roles.core.privacy')],
    [withPath({ privacy: 'public' }, level), named('securityPaths[0].privacy')],
    [withCore({ privacy: 'localOnly' }), 'roles.core.privacy needs privacy, the lowest level of the project'],
    [{ ...rawWithTester(), targets: ['guard'], ...level, testers: { 'qa-desktop': { ...rawWithTester().testers['qa-desktop'], privacy: 'localOnly' } } }, 'testers.qa-desktop.privacy is not a field'],
    [withCore({ privacy: 'localOnly' }, { ...level, targets: ['plain'] }), 'roles.core.privacy raises the level of the project, which no chosen target holds (plain)'],
    [withPath({ privacy: 'localOnly' }, { ...level, targets: ['plain'] }), 'securityPaths[0].privacy raises the level of the project, which no chosen target holds (plain)'],
  ];
  for (const [raw, line] of examples) assert.throws(() => read(raw), refusal(line), line);
  assert.equal(read(withCore({ privacy: 'noStoring' }, { ...level, targets: ['plain'] })).roles.find(({ name }) => name === 'core').privacy, 'noStoring');
});

test('TC-spec-targets-privacy-budget-05 privacy and budget are refused where no chosen target holds them or a provider is below the level', () => {
  const unheld = (field, targets) => `${field} is held by no chosen target (${targets})`;
  const below = (target, needed, has) => `privacy is ${needed}, and the provider of ${target} is ${has}`;
  const unstated = (needed) => `${below('claude-code', needed, 'open')}: none is stated in providerPrivacy, so it counts as open`;
  const both = { targets: ['claude-code', 'guard'] };
  const stated = { ...both, providerPrivacy: { 'claude-code': 'noTraining' } };
  const budget = { task: { planShare: 5 }, day: { planShare: 20 } };
  const refused = [
    [{ privacy: 'open' }, unheld('privacy', 'claude-code')],
    [{ budget }, unheld('budget', 'claude-code')],
    [{ targets: ['guard', 'fixed'], privacy: 'noStoring' }, below('fixed', 'noStoring', 'noTraining')],
    [{ ...both, privacy: 'noTraining' }, unstated('noTraining')],
    [{ ...stated, privacy: 'noStoring' }, below('claude-code', 'noStoring', 'noTraining')],
    [{ targets: ['guard'], providerPrivacy: { 'claude-code': 'open' } }, 'providerPrivacy.claude-code is not a chosen target'],
    [{ targets: ['fixed'], providerPrivacy: { fixed: 'open' } }, 'providerPrivacy.fixed has a fixed level, noTraining, which is not stated'],
    [{ ...both, providerPrivacy: { 'claude-code': 'public' } }, `providerPrivacy.claude-code must be one of ${LEVELS}`],
  ];
  for (const [parts, line] of refused) assert.throws(() => read(goCli(parts)), refusal(line), JSON.stringify(parts));
  for (const parts of [{ targets: ['guard', 'fixed'], privacy: 'noTraining' }, { ...both, privacy: 'open' }, { ...stated, privacy: 'noTraining' }, { targets: ['guard', 'fixed'], budget }]) assert.doesNotThrow(() => read(goCli(parts)), JSON.stringify(parts));

  const repo = emptyRepo();
  const { status, stderr } = runBuild(goCli({ privacy: 'open' }), repo);
  assert.notEqual(status, 0);
  assert.equal(stderr.trim(), `team spec: ${unheld('privacy', 'claude-code')}.`);
  assert.equal(git(['status', '--porcelain', '--untracked-files=all'], repo), '');
  assert.equal(existsSync(join(commonDir(repo), 'autopilot')), false);
});

test('TC-spec-targets-privacy-budget-05 a target that sends the code to a company is never stated as localOnly', () => {
  const never = (target, company) => `providerPrivacy.${target} cannot be localOnly: ${target} sends the code of the project to ${company}`;
  const stated = (target, level) => ({ targets: [target, 'guard'], providerPrivacy: { [target]: level } });
  const relay = { privacy: false, raised: false, budget: false, providerLevel: null, sendsCodeTo: 'Example' };

  assert.throws(() => read(goCli(stated('claude-code', 'localOnly'))), refusal(never('claude-code', 'Anthropic')));
  assert.throws(() => validSpec(goCli(stated('relay', 'localOnly')), { targets: { ...MADE_UP, relay } }), refusal(never('relay', 'Example')));
  assert.equal(read(goCli({ ...stated('claude-code', 'noStoring'), privacy: 'noStoring' })).providerPrivacy['claude-code'], 'noStoring');
});
