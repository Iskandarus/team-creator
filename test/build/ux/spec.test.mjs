import { emptyRepo, git, removeTempFolders, runBuild, specOf } from '../../support.mjs';
import { UX, uiSpec } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';

after(removeTempFolders);

const [first, , third] = UX.scenarios;
const broken = (part) => uiSpec({ ...UX, ...part });
const without = (spec, field) => Object.fromEntries(Object.entries(spec).filter(([key]) => key !== field));

function refused(spec, line) {
  const repo = emptyRepo();

  const result = runBuild(spec, repo);

  assert.equal(result.status, 1, result.stdout);
  assert.equal(result.stderr.trim(), line);
  assert.equal(git(['status', '--porcelain', '--untracked-files=all'], repo), '');
}

const SCENARIOS = 'team spec: ux.scenarios must hold exactly 3 scenarios.';
const BROKEN = [
  ['two scenarios', { scenarios: [first, third] }, SCENARIOS],
  ['four scenarios', { scenarios: [...UX.scenarios, 'A member reads the result'] }, SCENARIOS],
  ['no scenario', { scenarios: [] }, SCENARIOS],
  ['no user', { users: [] }, 'team spec: ux.users must be a list that is not empty.'],
  ['no platform', { platforms: [] }, 'team spec: ux.platforms must be a list that is not empty.'],
  ['a platform that is no lowercase name', { platforms: ['Web App'] }, 'team spec: ux.platforms[0] is not a lowercase name.'],
  ['a blank second scenario', { scenarios: [first, '  ', third] }, 'team spec: ux.scenarios[1] is missing or not of its form.'],
  ['a field the profile does not have', { screens: ['Home'] }, 'team spec: ux.screens is not a field.'],
];

for (const [name, part, line] of BROKEN) {
  test(`TC-ux-profile-02 the build refuses a profile with ${name}`, () => refused(broken(part), line));
}

const MISSING = 'team spec: ux is missing: a project with a UI holds its users, 3 main scenarios and platforms.';
const ONLY_UI = 'team spec: ux is only for a project with a UI: set ui to true.';
const MISMATCHED = [
  ['ui true and no ux', without(uiSpec(), 'ux'), MISSING],
  ['ux and ui false', { ...uiSpec(), ui: false }, ONLY_UI],
  ['ux and no ui', without(uiSpec(), 'ui'), ONLY_UI],
  ['ui that is a word', { ...specOf('web-front-end'), ui: 'yes' }, 'team spec: ui must be one of true, false.'],
];

for (const [name, spec, line] of MISMATCHED) {
  test(`TC-ux-profile-03 the build refuses ${name}`, () => refused(spec, line));
}
