import { MAPPING, configKit, configOf, configProfile } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { describeProfile, lineOf, noSuchSource, shippedProfile } from '../../setup/kit-profile/support.mjs';
import { removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const PATH = "capabilities.config.file.path must be a .json or .toml file in a folder of the kit's own.";
const KEY = 'capabilities.config.file.values[0].key is not a dotted name.';

/** The shipped profile on a bare that does not exist, its `config` the one of `configOf(file)`, or `config` itself when given. */
function shippedWith(file, config = configOf(file)) {
  const profile = shippedProfile({ source: noSuchSource() });
  profile.capabilities.config = config;
  return profile;
}

const withValues = (values) => ({ values });

const FAULTS = [
  ['a file at the root', { path: 'package.json', format: 'json' }, PATH],
  ['the settings of Claude Code', { path: '.claude/settings.json', format: 'json' }, PATH],
  ['a file of the editor', { path: '.vscode/tasks.json', format: 'json' }, PATH],
  ['a file of GitHub', { path: '.github/x.json', format: 'json' }, PATH],
  ['a path above the project', { path: '../x.json', format: 'json' }, PATH],
  ['a path of another format', { path: 'loop/config.yaml' }, PATH],
  ['a format with no reader', { path: 'loop/config.yaml', format: 'yaml' }, 'capabilities.config.file.format must be one of json, toml.'],
  ['an answer the creator does not have', withValues([{ key: 'name', answer: 'secretVariables' }]), 'capabilities.config.file.values[0].answer is not an answer the creator has.'],
  ['a key with an empty part', withValues([{ key: 'a..b', answer: 'project.name' }]), KEY],
  ['a key of the prototype', withValues([{ key: '__proto__.x', answer: 'project.name' }]), KEY],
  ['a key beside one under it', withValues([{ key: 'limits.lines', answer: 'form.maxFileLines' }, { key: 'limits', answer: 'project.name' }]), 'capabilities.config.file.values[1].key repeats or lies under another key.'],
];

function assertRefused(profile, line) {
  const run = describeProfile(profile);

  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.equal(run.stderr, '');
  assert.equal(run.stdout, lineOf({ ok: false, reason: `kit profile: ${line}` }));
  assert.deepEqual(run.left, []);
}

for (const [name, file, line] of FAULTS) {
  test(`TC-kit-config-file-04 a configuration file another tool reads, or an answer the creator lacks, is refused before anything is fetched: ${name}`, () => {
    assertRefused(shippedWith(file), line);
  });
}

test('TC-kit-config-file-04 a configuration file beside the loader of the default kit is refused before anything is fetched', () => {
  const shipped = shippedProfile().capabilities.config;

  assertRefused(shippedWith(null, { ...shipped, file: configOf().file }), 'capabilities.config.file is not for the loader of the default kit, which reads autopilot.config.json.');
});

test('TC-kit-config-file-04 a starting text the kit does not hold is named as missing from its configuration', () => {
  const kit = configKit();
  const profile = configProfile(kit, { from: 'templates/config.toml' });
  profile.capabilities.config.files = ['loop.sh'];
  profile.install.files = ['loop.sh', 'tasks.md'];

  const run = describeProfile(profile);

  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.equal(run.stdout, lineOf({ ok: false, source: kit.url, pin: { commit: kit.commit }, commit: kit.commit, missing: ['config: templates/config.toml'] }));
  assert.deepEqual(run.left, []);
});

test('a profile whose configuration file fits is read, and the kit that holds its starting text has config', () => {
  const kit = configKit({ 'templates/config.toml': 'name = "x"\n' });

  const run = describeProfile(configProfile(kit, { from: 'templates/config.toml', values: MAPPING }));

  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.ok(JSON.parse(run.stdout).has.includes('config'));
});

const OTHER_TOOLS = ['.codex/config.toml', '.gemini/settings.json', '.gitlab/x.json', '.circleci/x.json', '.zed/x.json', '.kiro/x.json', '.continue/x.json', '.windsurf/x.json', 'loop/.claude/config.json', 'loop/.github/x.json'];

for (const path of OTHER_TOOLS) {
  test(`TC-kit-config-file-08 a configuration file in a folder another tool reads is refused before anything is fetched: ${path}`, () => {
    assertRefused(shippedWith({ path, format: path.endsWith('.toml') ? 'toml' : 'json' }), PATH);
  });
}
