import { treeKit } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { changedOn, commitFiles, loopOf, loopSpec, mergedTeam, specOn } from '../../build/described-kit/support.mjs';
import { git, removeTempFolders } from '../../support.mjs';
import { loopKit } from '../kit-profile/support.mjs';
import { BRANCH, LOCK, namedSetup } from '../named-kit/support.mjs';
import { lines, runSetup } from '../support.mjs';

after(removeTempFolders);

const RULES = '.claude/CLAUDE.md';
const STYLE = '.claude/rules/kit/style.md';
const SERVERS = '.mcp.json';
const TEXTS = {
  'loop.sh': '#!/bin/sh\n# runs until the stop word\n',
  'tasks.md': '- [ ] one\n',
  [RULES]: '# Kit rules\n',
  [STYLE]: '# Style\n',
  [SERVERS]: '{"mcpServers":{"kit":{"command":"kit-mcp"}}}\n',
};
const WHAT_CHANGED = '## What changed';
const WROTE = "The kit's copy wrote";

const top = (paths) => ['## Read before the merge', '', "The kit's profile copies these files, which every agent of the team reads as instructions, rules or MCP servers:", '', ...paths.map((path) => `- \`${path}\``), '', WHAT_CHANGED].join('\n');
const wrote = (paths) => `${WROTE} ${paths.join(', ')}, which every agent of the team reads; read them before the merge.`;

/** The usual opening of the body of a kit's pull request for a kit copied from `kit` at its commit. */
const usual = (kit) => `${WHAT_CHANGED}\n\nThe kit of the team from \`${kit.url}\` at the commit \`${kit.commit}\`: the files its profile copies, `;

/** The merged team of a project with no CLAUDE.md of its own on a same-path kit copying the loop files and the three shared files, and `before(repo)` run on main after the merge. */
function sharedTeam(before = () => {}) {
  const kit = treeKit(TEXTS, ['loop.sh']);
  const profile = loopOf(kit, { install: { way: 'copy', files: ['loop.sh', 'tasks.md', RULES, '.claude/rules/', SERVERS] } });
  const project = mergedTeam(loopSpec({ source: kit.url, commit: kit.commit, profile }));
  assert.equal(git(['ls-files', '--', RULES, SERVERS], project.repo), '');
  before(project.repo);
  return { kit, repo: project.repo };
}

const CASES = [
  ['as given', () => {}, [RULES, STYLE, SERVERS]],
  ['main already tracks the style rule with the kit bytes', (repo) => commitFiles(repo, { [STYLE]: TEXTS[STYLE] }, 'Take the style rule of the kit'), [RULES, SERVERS]],
];

for (const [name, before, listed] of CASES) {
  test(`TC-copy-team-places-03 a copy onto the shared files the record does not list is let in, locked, and listed at the top of the pull request and on stdout: ${name}`, async () => {
    const { kit, repo } = sharedTeam(before);
    const fake = namedSetup();

    const run = await runSetup(repo, fake.env);

    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(changedOn(repo, BRANCH), ['loop.sh', 'tasks.md', LOCK, ...listed].sort());
    const locked = JSON.parse(git(['show', `${BRANCH}:${LOCK}`], repo)).files;
    assert.deepEqual([RULES, STYLE, SERVERS].filter((path) => !/^[0-9a-f]{64}$/.test(locked[path] ?? '')), [], JSON.stringify(locked));
    const body = fake.model().pulls[0].body;
    assert.ok(body.startsWith(`${top(listed)}\n`), body);
    assert.ok(body.slice(body.indexOf(WHAT_CHANGED)).startsWith(usual(kit)), body);
    assert.ok(lines(run.stdout).includes(wrote(listed)), run.stdout);
  });
}

test('TC-copy-team-places-03 a copy of none of the shared files opens the pull request with what changed and says no such line', async () => {
  const kit = loopKit();
  const { repo } = mergedTeam(specOn(kit));
  const fake = namedSetup();

  const run = await runSetup(repo, fake.env);

  assert.equal(run.status, 0, run.stderr);
  const body = fake.model().pulls[0].body;
  assert.equal(body.split('\n')[0], WHAT_CHANGED);
  assert.ok(body.startsWith(usual(kit)), body);
  assert.deepEqual(lines(run.stdout).filter((line) => line.startsWith(WROTE)), []);
});
