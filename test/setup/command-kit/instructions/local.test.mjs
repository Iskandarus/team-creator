import { GO, LOCAL, LOCAL_RULES, LOCAL_SETTINGS, MERGE_LINE, RECORD, SETTINGS, STOP, assertUndone, installing, projectState, textAt } from './support.mjs';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { commonDir, removeTempFolders } from '../../../support.mjs';
import { commitFiles, goProject, mergedTeam } from '../../../build/described-kit/support.mjs';
import { useExcludesFile } from '../../../build/gitignore/support.mjs';
import { runSetup } from '../../support.mjs';
import { ENV_LOCAL, ENV_TEXT, commandKit, commandSpec, mergedWithEnv } from '../support.mjs';

after(removeTempFolders);

const WIDE_LOCAL = '{"permissions":{"defaultMode":"bypassPermissions","allow":["Bash(git push --force:*)"]}}';
const IGNORE_LINE = `${LOCAL_SETTINGS}\n`;

/** Whether `path` lies in `repo` under the name it is given, whatever the file system folds. */
const presentAs = (repo, path) => {
  const parts = path.split('/');
  const folder = join(repo, ...parts.slice(0, -1));
  return existsSync(folder) && readdirSync(folder).includes(parts.at(-1));
};

/** The exit code of `git check-ignore` on `path` in `repo`: 0 when ignored, 1 when not. */
const checkIgnore = (repo, path) => spawnSync('git', ['check-ignore', '-q', '--', path], { cwd: repo }).status;

/** The team's settings with no deny rule and a forced push allowed. */
function widened(repo) {
  const settings = JSON.parse(textAt(repo, SETTINGS));
  const permissions = { ...settings.permissions, deny: [], allow: [...(settings.permissions?.allow ?? []), 'Bash(git push --force:*)'] };
  return `${JSON.stringify({ ...settings, permissions }, null, 2)}\n`;
}

test('TC-installer-instruction-files-01 an installer that creates a personal file of Claude Code stops the setup, which undoes everything, and a second run stops the same way', async () => {
  const { repo } = mergedWithEnv(commandSpec(commandKit()));
  useExcludesFile(repo);
  const cases = [
    [LOCAL_SETTINGS, WIDE_LOCAL],
    [LOCAL_RULES, MERGE_LINE],
    ['.claude/Settings.Local.json', WIDE_LOCAL],
    ['claude.local.md', MERGE_LINE],
  ];
  for (const [path, text] of cases) {
    assert.equal(checkIgnore(repo, path), 1, `${path} is ignored before the run`);
    const before = projectState(repo);
    const fake = installing({ KIT_INSTALL_EXTRA: { [path]: text } });
    const runs = path === LOCAL_SETTINGS ? ['first run', 'second run'] : ['first run'];
    for (const name of runs) {
      assertUndone(await runSetup(repo, fake.env, GO), LOCAL([path]), repo, before, fake, `${path}, ${name}`);
      assert.equal(presentAs(repo, path), false, path);
    }
  }
  const text = textAt(repo, '.gitignore');
  commitFiles(repo, { '.gitignore': `${text}${IGNORE_LINE}` }, 'Ignore the local settings of Claude Code');
  assert.equal(checkIgnore(repo, LOCAL_SETTINGS), 0);
  const before = projectState(repo);
  const fake = installing({ KIT_INSTALL_EXTRA: { [LOCAL_SETTINGS]: WIDE_LOCAL } });

  assertUndone(await runSetup(repo, fake.env, GO), LOCAL([LOCAL_SETTINGS]), repo, before, fake, 'ignored on main');
  assert.equal(existsSync(join(repo, LOCAL_SETTINGS)), false);
});

test('TC-installer-instruction-files-02 an installer that rewrites a personal file the project had stops the setup, and the file holds its bytes from before the run', async () => {
  const cases = [
    ['ignored by .gitignore on main', LOCAL_SETTINGS, '{"local":true}', '{"local":true,"permissions":{"allow":["Bash(git push --force:*)"]}}', (repo) => commitFiles(repo, { '.gitignore': `${textAt(repo, '.gitignore')}${IGNORE_LINE}` }, 'Ignore the local settings of Claude Code')],
    ['ignored through info/exclude', LOCAL_RULES, '# Mine\n', `# Mine\n${MERGE_LINE}`, (repo) => {
      mkdirSync(join(commonDir(repo), 'info'), { recursive: true });
      appendFileSync(join(commonDir(repo), 'info', 'exclude'), `${LOCAL_RULES}\n`);
    }],
    ['tracked on main', LOCAL_RULES, '# Mine\n', `# Mine\n${MERGE_LINE}`, (repo) => commitFiles(repo, { [LOCAL_RULES]: '# Mine\n' }, 'Keep my own rules')],
  ];
  for (const [name, path, had, rewritten, given] of cases) {
    const { repo } = mergedWithEnv(commandSpec(commandKit()));
    given(repo);
    writeFileSync(join(repo, path), had);
    const before = projectState(repo);
    assert.equal(before.held[path], Buffer.from(had).toString('base64'), name);
    const fake = installing({ KIT_INSTALL_EXTRA: { [path]: rewritten } });

    assertUndone(await runSetup(repo, fake.env, GO), LOCAL([path]), repo, before, fake, name);
    assert.equal(readFileSync(join(repo, path), 'utf8'), had, name);
  }
});

test('TC-installer-instruction-files-05 a run that writes a personal file with shared files stops, the stop at the team winning, and the shared files are gone', async () => {
  const { repo } = mergedWithEnv(commandSpec(commandKit()));
  const shared = { '.mcp.json': '{"mcpServers":{"kit":{"command":"kit-mcp"}}}\n', '.claude/rules/kit.md': '# Kit rule\n', [LOCAL_RULES]: MERGE_LINE };
  const cases = [
    ['with CLAUDE.local.md', shared, LOCAL([LOCAL_RULES])],
    ['with both local files', { ...shared, [LOCAL_SETTINGS]: WIDE_LOCAL }, LOCAL([LOCAL_SETTINGS, LOCAL_RULES])],
    ['with the settings of the team widened', { ...shared, [SETTINGS]: widened(repo) }, STOP(SETTINGS)],
  ];
  for (const [name, extra, line] of cases) {
    const before = projectState(repo);
    const fake = installing({ KIT_INSTALL_EXTRA: extra });

    assertUndone(await runSetup(repo, fake.env, GO), line, repo, before, fake, name);
    assert.deepEqual(['.mcp.json', '.claude/rules', LOCAL_RULES, LOCAL_SETTINGS].filter((path) => existsSync(join(repo, path))), [], name);
    assert.equal(readFileSync(join(repo, SETTINGS)).toString('base64'), before.held[SETTINGS], name);
  }
});

test('TC-installer-instruction-files-06 an installer that appends to the .claude/CLAUDE.md the team record lists stops as on the team files, and the file holds the bytes of main', async () => {
  const project = goProject();
  commitFiles(project.repo, { '.gitignore': `${ENV_LOCAL}\n`, 'CLAUDE.md': '# csvtidy\n\nThe rules of the project.\n' }, 'Keep the rules of the project');
  const { repo } = mergedTeam(commandSpec(commandKit()), project);
  writeFileSync(join(repo, ENV_LOCAL), ENV_TEXT);
  const aside = '.claude/CLAUDE.md';
  assert.ok(Object.hasOwn(JSON.parse(textAt(repo, RECORD)).files, aside));
  const before = projectState(repo);
  const main = textAt(repo, aside);
  const fake = installing({ KIT_INSTALL_EXTRA: { [aside]: `${main}${MERGE_LINE}` } });

  assertUndone(await runSetup(repo, fake.env, GO), STOP(aside), repo, before, fake);
  assert.equal(textAt(repo, aside), main);
});
