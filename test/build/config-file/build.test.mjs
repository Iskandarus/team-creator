import { CHECKS, KIT_TOML, configKit, configSpec, noKit } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { buildOn, commitFiles, goProject, proposeOn } from '../described-kit/support.mjs';
import { hasCreatorFolder, statusOf } from '../../setup/kit-check/named-kit.mjs';
import { git, removeTempFolders } from '../../support.mjs';
import { bulletsUnder, sectionText, shown } from '../../edit/support.mjs';

after(removeTempFolders);

const BRANCH = 'creator/build-team';
const COMMANDS = `[${CHECKS.map((line) => `"${line}"`).join(', ')}]`;
const KIT_JSON = `${JSON.stringify({ model: 'opus', name: 'my project', limits: { files: 20, lines: 200 } }, null, 2)}\n`;

const textIn = (repo, path) => readFileSync(join(repo, path), 'utf8');

/** A project built on a kit that holds `files`, with the configuration `file` of its profile and the board `number`; the answer of the build and the project. */
function builtOn(files, file, number) {
  const kit = configKit(files);
  const { repo } = goProject();
  const built = buildOn(repo, configSpec(kit, file, number));
  return { built, repo };
}

test('TC-kit-config-file-02 the starting text of the kit keeps every line but the values the answers set, and the missing tables go to its end', () => {
  const { built, repo } = builtOn({ 'templates/config.toml': KIT_TOML }, { from: 'templates/config.toml' }, 17);
  const proposed = proposeOn(repo);

  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  assert.equal(shown(repo, BRANCH, 'loop/config.toml').toString('utf8'), `# The loop reads this file at every start.\nname = "csvtidy"  # yours\nmodel = "opus"\n\n[limits]\nlines = 350\nfiles = 20\n\n[verify]\ncommands = ${COMMANDS}\n\n[tracker]\nboard = 17\n`);
  assert.equal(git(['log', '-1', '--format=%s', `main..${BRANCH}`, '--', 'loop/config.toml'], repo), 'Add the configuration of the kit');
  assert.ok(proposed.pulls[0].body.includes("- The kit's own configuration `loop/config.toml` is written from the owner's answers, on the kit's own `templates/config.toml`, whose other values stay."), proposed.pulls[0].body);
});

test('TC-kit-config-file-02 a JSON starting text keeps its other keys and their order', () => {
  const { built, repo } = builtOn({ 'templates/config.toml': KIT_TOML, 'templates/config.json': KIT_JSON }, { path: 'loop/config.json', format: 'json', from: 'templates/config.json' }, 17);

  assert.equal(built.status, 0, built.stderr);
  assert.equal(textIn(repo, 'loop/config.json'), `${JSON.stringify({ model: 'opus', name: 'csvtidy', limits: { files: 20, lines: 350 }, verify: { commands: CHECKS }, tracker: { board: 17 } }, null, 2)}\n`);
});

test('TC-kit-config-file-05 a configuration file the project already has is kept byte for byte, and the settings the team needs in it are named', () => {
  const kit = configKit({ 'templates/config.toml': KIT_TOML });
  const { repo } = goProject();
  const own = 'model = "opus"\n\n[limits]\nlines = 200\n';
  commitFiles(repo, { 'loop/config.toml': own }, 'Configure the loop');

  const built = buildOn(repo, configSpec(kit));
  const proposed = proposeOn(repo);

  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  const { body } = proposed.pulls[0];
  assert.deepEqual([textIn(repo, 'loop/config.toml'), git(['show', `${BRANCH}:loop/config.toml`], repo)], [own, own.trimEnd()]);
  assert.ok(bulletsUnder(body, 'Files the project already had, kept as they are').includes('loop/config.toml'), body);
  assert.equal(sectionText(body, 'Settings the kit needs').trimEnd(), ['### Settings the kit needs', '', '- `name`: `"csvtidy"`', '- `limits.lines`: `350`', `- \`verify.commands\`: \`${JSON.stringify(CHECKS)}\``].join('\n'));
});

const UNREAD = (key) => `the kit's configuration templates/config.toml writes ${key} in a way the creator does not read, and nothing was written`;

const STOPS = [
  ['a list over several lines', () => configKit({ 'templates/config.toml': '[limits]\nlines = [\n  200,\n]\n' }), { from: 'templates/config.toml' }, UNREAD('limits.lines')],
  ['a table on one line', () => configKit({ 'templates/config.toml': 'name = "x"\nlimits = { lines = 200 }\n' }), { from: 'templates/config.toml' }, UNREAD('limits.lines')],
  ['a JSON text with a comment', () => configKit({ 'templates/config.toml': KIT_TOML, 'templates/config.json': '{\n  // the loop\n  "name": "x"\n}\n' }), { path: 'loop/config.json', format: 'json', from: 'templates/config.json' }, "the kit's configuration templates/config.json is not valid JSON, and nothing was written"],
  ['a path in a folder of a role', noKit, { path: 'internal/loop.toml' }, "team spec: kit.profile.capabilities.config.file.path lies in a folder of roles.core, and the configuration of the kit is the team's and not a role's."],
];

for (const [name, kitOf, file, line] of STOPS) {
  test(`TC-kit-config-file-06 a starting text the creator cannot read, or a file in a role's folder, stops the build with nothing written: ${name}`, () => {
    const { repo } = goProject();
    const head = git(['rev-parse', 'HEAD'], repo);

    const built = buildOn(repo, configSpec(kitOf(), file));

    assert.equal(built.status, 1, built.stdout + built.stderr);
    assert.equal(built.stderr, `${line}\n`);
    assert.deepEqual([statusOf(repo), git(['rev-parse', 'HEAD'], repo), hasCreatorFolder(repo), built.left], ['', head, false, []]);
  });
}
