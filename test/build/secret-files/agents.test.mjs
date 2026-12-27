import { sectionOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { profileWithout } from '../kit-profile/support.mjs';
import { AGENTS, SECTION, sectionSaying, teamWith } from './support.mjs';

const FILES = ['.env', 'config/local.env'];
const SAID = sectionSaying('`.env` and `config/local.env`');

const agentsIn = (team) => [...team].filter(([path]) => path.startsWith('.claude/agents/'));

const KITS = [
  ['the full spec', {}, 'Temporary files'],
  ['a project that keeps its own CLAUDE.md', { aside: true }, 'Temporary files'],
  ['a kit without worktrees', { profile: profileWithout(['worktrees']) }, 'Temporary files'],
  ['a kit without the ledger', { profile: profileWithout(['journal']) }, 'Failure'],
];

for (const [label, options, next] of KITS) {
  test(`TC-secret-files-01 every agent file says once not to open the files with secrets: ${label}`, () => {
    const agents = agentsIn(teamWith(FILES, options));

    assert.deepEqual(agents.map(([path]) => path).sort(), [...AGENTS].sort());
    for (const [path, text] of agents) {
      assert.equal(text.split(`## ${SECTION}\n`).length, 2, path);
      assert.ok(text.includes(`\n\n${SAID}\n\n## ${next}\n`), path);
      assert.equal(sectionOf(text, SECTION).trim(), SAID, path);
    }
  });
}

test('TC-secret-files-01 on a kit without worktrees no agent file holds the word worktree', () => {
  const agents = agentsIn(teamWith(FILES, { profile: profileWithout(['worktrees']) }));

  assert.deepEqual(agents.filter(([, text]) => /worktree/i.test(text)).map(([path]) => path), []);
});

test('a file with secrets whose name would break the Markdown stays on one line of the agent files in code marks', () => {
  for (const [path, text] of agentsIn(teamWith(['a`b\n\n## Next']))) assert.ok(text.includes(`\n${sectionSaying('``a`b\\n\\n## Next``')}\n`), path);
});
