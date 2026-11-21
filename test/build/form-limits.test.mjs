import { emptyRepo, git, removeTempFolders, runBuild, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { configOf } from '../../build/render/config.mjs';
import { teamFiles } from '../../build/render/files.mjs';
import { SpecError } from '../../build/spec/fields.mjs';
import { validSpec } from '../../build/spec/validate.mjs';

after(removeTempFolders);

const formOf = (form) => configOf(validSpec({ ...specOf('go-cli'), form })).raw.form;

test('a spec without form limits gets the strict ones: 126, 350 lines and 7 files per folder', () => {
  const { maxCodePoint, maxFileLines, maxFilesPerFolder } = formOf({ exemptions: [] });

  assert.deepEqual({ maxCodePoint, maxFileLines, maxFilesPerFolder }, { maxCodePoint: 126, maxFileLines: 350, maxFilesPerFolder: 7 });
});

test('a spec of a project with looser rules sets its own form limits, which the kit loader takes', () => {
  const { maxCodePoint, maxFileLines, maxFilesPerFolder } = formOf({ maxCodePoint: 1114111, maxFileLines: 1400, maxFilesPerFolder: 60 });

  assert.deepEqual({ maxCodePoint, maxFileLines, maxFilesPerFolder }, { maxCodePoint: 1114111, maxFileLines: 1400, maxFilesPerFolder: 60 });
});

test('a form limit that is not a whole number in its range is refused by its field', () => {
  for (const [form, field] of [[{ maxFileLines: 0 }, 'form.maxFileLines'], [{ maxFilesPerFolder: 2.5 }, 'form.maxFilesPerFolder'], [{ maxCodePoint: 100 }, 'form.maxCodePoint'], [{ maxCodePoint: 1114112 }, 'form.maxCodePoint']]) {
    assert.throws(() => validSpec({ ...specOf('go-cli'), form }), (error) => error instanceof SpecError && error.message.includes(field), field);
  }
});

test('the rules and the reviewer of a team with looser limits name those limits, not the strict ones', () => {
  const files = teamFiles(validSpec({ ...specOf('go-cli'), form: { maxCodePoint: 1114111, maxFileLines: 1400, maxFilesPerFolder: 60 } }));

  for (const path of ['CLAUDE.md', '.claude/agents/reviewer.md']) {
    assert.match(files.get(path), /1400 lines a file, 60 files a folder/, path);
    assert.doesNotMatch(files.get(path), /350/, path);
  }
  assert.match(teamFiles(validSpec(specOf('go-cli'))).get('CLAUDE.md'), /350 is the ceiling/);
});

test('the creator record is exempt from the file length, since it holds the whole spec of the team', () => {
  const { exemptions } = formOf({ exemptions: [] });

  assert.ok(exemptions.some(({ rules, path }) => path === '.claude/autopilot-team.lock.json' && rules.includes('file-length') && rules.length === 1));
});

test('the kit configuration is exempt from the file length, since the team of a large project writes it past the ceiling', () => {
  const { exemptions } = formOf({ exemptions: [] });

  assert.ok(exemptions.some(({ rules, path }) => path === 'autopilot.config.json' && rules.includes('file-length') && rules.length === 1));
});

function projectWithMockups() {
  const repo = emptyRepo();
  for (const path of ['docs/design/mockups/home.html', 'docs/design/mockups/screens/list.css', 'docs/design/system/tokens.md', 'docs/design/icons/folder.svg']) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), 'x\n');
  }
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'Draw the mockups'], repo);
  return repo;
}

const docsExemption = (path) => ({ ...specOf('go-cli'), form: { exemptions: [{ rules: ['docs-extension'], path, reason: 'the mockups are HTML and CSS' }] } });

test('the build refuses a docs-extension exemption wider than the folder that holds the HTML, CSS and JS files under it, naming that folder, and writes nothing', () => {
  const repo = projectWithMockups();
  const result = runBuild(docsExemption('docs/design/'), repo);

  assert.equal(result.status, 1, result.stdout);
  assert.ok(result.stderr.includes('form.exemptions[0].path') && result.stderr.includes('docs/design/mockups/'), result.stderr);
  assert.equal(existsSync(join(repo, 'autopilot.config.json')), false);
});

test('the build takes a docs-extension exemption by the narrowest folder of those files, or by a folder that holds none yet', () => {
  for (const path of ['docs/design/mockups/', 'docs/drawings/']) assert.equal(runBuild(docsExemption(path), projectWithMockups()).status, 0, path);
});
