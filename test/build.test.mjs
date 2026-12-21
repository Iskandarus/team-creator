import { CLONE, commonDir, emptyRepo, git, pinnedKitEnvironment, removeTempFolders, runBuild, runBuildFrom, specOf, tempFolder } from './support.mjs';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { renderText } from '../build/render/template.mjs';

after(removeTempFolders);

test('the build writes a README and the first decisions into an empty repository and keeps a copy of the spec', () => {
  const repo = emptyRepo();
  const result = JSON.parse(runBuild(specOf('go-cli'), repo).stdout);

  assert.equal(result.readme, 'written');
  assert.match(readFileSync(join(repo, 'README.md'), 'utf8'), /^# csvtidy\n\nA command line tool that cleans CSV files/);
  assert.deepEqual(result.decisions, ['common']);
  assert.equal(readFileSync(join(commonDir(repo), 'autopilot', 'decisions', 'common.md'), 'utf8'), '- The tool keeps the input file unchanged unless --in-place is given (owner, setup).\n');
  assert.deepEqual(JSON.parse(readFileSync(join(commonDir(repo), 'autopilot', 'creator', 'team-spec.json'), 'utf8')), specOf('go-cli'));
});

test('the build keeps a file the project already tracks, leaves its README alone and keeps its decisions', () => {
  const repo = emptyRepo();
  writeFileSync(join(repo, 'README.md'), '# Own readme\n');
  writeFileSync(join(repo, 'CLAUDE.md'), '# Own rules\n');
  git(['add', '.'], repo);
  git(['commit', '-q', '-m', 'Add the readme and the rules'], repo);
  const decisions = join(commonDir(repo), 'autopilot', 'decisions');
  mkdirSync(decisions, { recursive: true });
  writeFileSync(join(decisions, 'common.md'), '- An earlier decision.\n');

  const result = JSON.parse(runBuild(specOf('go-cli'), repo).stdout);

  assert.equal(result.readme, 'body');
  assert.deepEqual(result.kept, ['CLAUDE.md']);
  assert.deepEqual(result.decisions, []);
  assert.equal(readFileSync(join(repo, 'README.md'), 'utf8'), '# Own readme\n');
  assert.equal(readFileSync(join(repo, 'CLAUDE.md'), 'utf8'), '# Own rules\n');
  assert.equal(readFileSync(join(decisions, 'common.md'), 'utf8'), '- An earlier decision.\n');
  assert.ok(existsSync(join(repo, '.claude', 'agents', 'core.md')));
});

test('the build removes a spec file written inside the project once it has kept its copy, and leaves it after a refusal', () => {
  const repo = emptyRepo();
  const file = join(repo, 'autopilot-team-spec.json');
  writeFileSync(file, JSON.stringify({ ...specOf('go-cli'), owner: { ...specOf('go-cli').owner, level: 'Expert' } }));
  assert.equal(runBuildFrom(file, repo).status, 1);
  assert.ok(existsSync(file));

  writeFileSync(file, JSON.stringify(specOf('go-cli')));
  const result = runBuildFrom(file, repo);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).specMoved, true);
  assert.ok(!existsSync(file));
  assert.ok(!git(['status', '--porcelain'], repo).includes('autopilot-team-spec.json'));
});

test('the build runs when it is started through a link to the skill folder, as the installed skill starts it', () => {
  const repo = emptyRepo();
  const link = join(tempFolder('link-'), 'autopilot-creator');
  symlinkSync(CLONE, link, process.platform === 'win32' ? 'junction' : 'dir');
  const spec = join(repo, 'autopilot-team-spec.json');
  writeFileSync(spec, JSON.stringify(specOf('go-cli')));

  const result = spawnSync(process.execPath, [join(link, 'build', 'build.mjs'), '--spec', spec, '--target', repo], { cwd: repo, env: pinnedKitEnvironment(), encoding: 'utf8' });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).ok, true);
  assert.ok(existsSync(join(repo, 'CLAUDE.md')));
});

test('the template language fills values, branches and lists and drops the lines of its tags', () => {
  const source = '# {{project.name}}\n\n{{#each roles}}\n- `{{name}}`{{#if model}} on {{model}}{{else}} on the default{{/if}}\n{{/each}}\n{{#if testers}}\nTesters.\n{{else}}\nNo testers.\n{{/if}}\n';
  const text = renderText(source, { project: { name: 'csvtidy' }, roles: [{ name: 'core', model: 'opus' }, { name: 'docs' }], testers: [] });
  assert.equal(text, '# csvtidy\n\n- `core` on opus\n- `docs` on the default\nNo testers.\n');
  assert.throws(() => renderText('{{missing}}', {}), /\{\{missing\}\} has no value/);
  assert.throws(() => renderText('{{#if a}}open', {}), /is never closed/);
});
