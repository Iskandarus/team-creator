import { GO, KIT_FILES, TOP, WROTE, changedOnBranch, installing, lockOnBranch } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { removeTempFolders } from '../../../support.mjs';
import { commitFiles } from '../../../build/described-kit/support.mjs';
import { lines, runSetup } from '../../support.mjs';
import { RUN, commandKit, commandSpec, mergedWithEnv } from '../support.mjs';

after(removeTempFolders);

const SERVERS = '{"mcpServers":{"kit":{"command":"kit-mcp"}}}\n';
const ALSO_WROTE = 'The installer also wrote';
const WHAT_CHANGED = '## What changed';

/** The body of the kit's pull request the stand-in gh holds. */
const bodyOf = (fake) => fake.model().pulls[0].body;

/** Asserts that `body` holds nothing but the usual one after its top section, which starts with what `TOP` gives. */
function assertUsualAfterTop(body, kit) {
  assert.ok(body.startsWith(`${WHAT_CHANGED}\n\nThe kit of the team from \`${kit.url}\` at \`v3\`, the commit \`${kit.commit}\`, as its own installer \`${RUN}\` put it into the project: `), body);
}

test('TC-installer-instruction-files-03 the shared files an installer writes are kit files, listed at the top of the pull request in code-point order and named on stdout', async () => {
  const cases = [
    [{ '.claude/CLAUDE.md': '# Kit rules\n', '.claude/rules/kit/deep/style.md': '# Style\n', '.mcp.json': SERVERS }, ['.claude/CLAUDE.md', '.claude/rules/kit/deep/style.md', '.mcp.json']],
    [{ '.claude/Rules/Kit.md': '# Kit rule\n', '.MCP.json': SERVERS }, ['.MCP.json', '.claude/Rules/Kit.md']],
  ];
  for (const [extra, listed] of cases) {
    const kit = commandKit();
    const { repo } = mergedWithEnv(commandSpec(kit));
    const fake = installing({ KIT_INSTALL_EXTRA: extra });

    const run = await runSetup(repo, fake.env, GO);

    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(changedOnBranch(repo), [...listed, ...KIT_FILES].sort());
    const locked = lockOnBranch(repo);
    assert.deepEqual(listed.filter((path) => !/^[0-9a-f]{64}$/.test(locked[path] ?? '')), [], JSON.stringify(locked));
    const body = bodyOf(fake);
    assert.ok(body.startsWith(`${TOP(listed)}\n`), body);
    assertUsualAfterTop(body.slice(body.indexOf(WHAT_CHANGED)), kit);
    assert.equal(body.slice(0, body.indexOf(WHAT_CHANGED)).includes('.claude/skills/kit/SKILL.md'), false);
    assert.ok(lines(run.stdout).includes(WROTE(listed)), run.stdout);
  }
});

const MAIN_SERVERS = '{"mcpServers":{}}\n';
const TEAM_RULE = '# Team rule\n';

test('TC-installer-instruction-files-04 a tracked shared file the installer changes is listed, one it writes with its own bytes is not, and a run that writes none has no top section', async () => {
  const cases = [
    ['rewrites .mcp.json', { KIT_INSTALL_EXTRA: { '.mcp.json': SERVERS } }, ['.mcp.json']],
    ['also writes the team rule again', { KIT_INSTALL_EXTRA: { '.mcp.json': SERVERS, '.claude/rules/team.md': TEAM_RULE }, KIT_INSTALL_LATER: ['.claude/rules/team.md'] }, ['.mcp.json']],
    ['writes none of the three', {}, []],
  ];
  for (const [name, extra, listed] of cases) {
    const kit = commandKit();
    const { repo } = mergedWithEnv(commandSpec(kit));
    commitFiles(repo, { '.mcp.json': MAIN_SERVERS, '.claude/rules/team.md': TEAM_RULE }, 'Add the servers and a rule of the team');
    const fake = installing(extra);

    const run = await runSetup(repo, fake.env, GO);

    assert.equal(run.status, 0, `${name}: ${run.stderr}`);
    const changed = changedOnBranch(repo);
    assert.deepEqual(changed, [...listed, ...KIT_FILES].sort(), name);
    assert.equal(Object.hasOwn(lockOnBranch(repo), '.mcp.json'), false, name);
    const body = bodyOf(fake);
    const said = lines(run.stdout);
    if (listed.length > 0) {
      assert.ok(body.startsWith(`${TOP(listed)}\n`), `${name}: ${body}`);
      assert.ok(said.includes("The installer also changed .mcp.json, which the project tracks; the kit's pull request holds them."), `${name}: ${run.stdout}`);
      assert.ok(said.includes(WROTE(listed)), `${name}: ${run.stdout}`);
    } else {
      assert.equal(body.split('\n')[0], WHAT_CHANGED, name);
      assert.deepEqual(said.filter((line) => line.startsWith(ALSO_WROTE)), [], name);
    }
    assertUsualAfterTop(body.slice(body.indexOf(WHAT_CHANGED)), kit);
    assert.equal(body.slice(0, body.indexOf(WHAT_CHANGED)).includes('.claude/rules/team.md'), false, name);
  }
});
