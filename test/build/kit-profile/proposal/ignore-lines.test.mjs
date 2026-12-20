import { loopOn, proposalLines, under } from './support.mjs';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { existsSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { teamGitignore } from '../../../../build/gitignore.mjs';
import { teamCommits } from '../../../../build/render/kit/commits.mjs';
import { shippedProfile } from '../../../../setup/kit-check/profile/shipped.mjs';
import { git, removeTempFolders } from '../../../support.mjs';
import { CLAUDE_LINES, GITIGNORE, STATE_LINE, projectWith, textIn } from '../../gitignore/support.mjs';

after(removeTempFolders);

const PATHS = ['.claude/agents/core.md', '.claude/settings.json', 'CLAUDE.md'];
const IGNORES_CLAUDE = 'node_modules/\n.claude/*\n';

const linesFor = (repo, state) => teamGitignore(repo, PATHS, loopOn({ state }));

const EXAMPLES = [
  { label: 'one folder and no .gitignore', state: ['.loop/'], added: ['.loop/'], text: '.loop/\n' },
  { label: 'two folders, the first ignored already', given: '.loop/\n', state: ['.loop/', 'var/kit/'], added: ['var/kit/'], text: '.loop/\nvar/kit/\n' },
  { label: 'two folders and none ignored', given: 'dist/\n', state: ['var/kit/', '.loop/'], added: ['var/kit/', '.loop/'], text: 'dist/\nvar/kit/\n.loop/\n' },
  { label: 'a folder a later line lets git see', given: '.loop/\n!.loop/\n', state: ['.loop/', 'var/kit/'], added: ['.loop/', 'var/kit/'], text: '.loop/\n!.loop/\n.loop/\nvar/kit/\n' },
  { label: 'a .gitignore that ignores .claude/*', given: IGNORES_CLAUDE, state: ['.loop/'], added: [...CLAUDE_LINES, '.loop/'], text: `${IGNORES_CLAUDE}${[...CLAUDE_LINES, '.loop/'].join('\n')}\n` },
];

for (const { label, given, state, added, text } of EXAMPLES) {
  test(`TC-kit-in-proposal-04 the state folders the project does not ignore yet are added in the order of the profile: ${label}`, () => {
    const { repo } = projectWith(given);

    assert.deepEqual(linesFor(repo, state), added);
    assert.equal(textIn(repo), text);
  });
}

test('TC-kit-in-proposal-04 a kit with no state folder adds no line and makes no file', () => {
  const { repo } = projectWith();

  assert.deepEqual(linesFor(repo, []), []);
  assert.equal(existsSync(join(repo, GITIGNORE)), false);
  assert.equal(git(['status', '--porcelain'], repo), '');
});

/** The subcommands of the git calls `run` makes, and its answer. */
function gitCallsOf(run) {
  const original = childProcess.spawnSync;
  const calls = [];
  childProcess.spawnSync = function spawnSync(command, args, options) {
    if (command === 'git') calls.push(args.find((arg) => !arg.startsWith('-')));
    return original.call(this, command, args, options);
  };
  syncBuiltinESMExports();
  try {
    return { answer: run(), calls };
  } finally {
    childProcess.spawnSync = original;
    syncBuiltinESMExports();
  }
}

const CALLS = [
  ['no .gitignore', undefined, ['.autopilot/'], ['status', 'check-ignore', 'check-ignore']],
  ['a .gitignore that ignores the folder', '.autopilot/\n', [], ['status', 'ls-files', 'check-ignore', 'check-ignore', 'ls-files']],
  ['a .gitignore that ignores .claude/*', IGNORES_CLAUDE, [...CLAUDE_LINES, '.autopilot/'], ['status', 'ls-files', 'check-ignore', 'check-ignore', 'check-ignore']],
];

for (const [label, given, added, calls] of CALLS) {
  test(`TC-kit-in-proposal-04 the default kit adds its line with the git calls it always made: ${label}`, () => {
    for (const options of [[], [shippedProfile()]]) {
      const { repo } = projectWith(given);

      assert.deepEqual(gitCallsOf(() => teamGitignore(repo, PATHS, ...options)), { answer: added, calls });
    }
  });
}

const OF_EARLIER = [
  ['.autopilot/ and a kit with another state folder', loopOn({ state: ['.loop/'] }), [STATE_LINE]],
  ['.autopilot/ and a kit with no state folder', loopOn({ state: [] }), [STATE_LINE]],
  ['the folder of another kit and the default kit', shippedProfile(), ['.loop/']],
];

for (const [label, profile, added] of OF_EARLIER) {
  test(`a line an earlier build recorded for the state of its kit is not called a place of the kit the team has now: ${label}`, () => {
    const [folder] = added;
    const alone = { body: under(proposalLines({ build: { gitignoreAdded: added }, profile }), '### Lines added to `.gitignore`')[0], commit: teamCommits(added, profile)[0].message };
    const beside = { body: under(proposalLines({ build: { gitignoreAdded: [...CLAUDE_LINES, ...added] }, profile }), '### Lines added to `.gitignore`')[0], commit: teamCommits([...CLAUDE_LINES, ...added], profile)[0].message };

    assert.equal(alone.body, `\`${folder}\` keeps the state of the kit an earlier build was made for out of git. Nothing else of the project changes:`);
    assert.equal(alone.commit, `Ignore the state folder ${folder}\n\nThe kit an earlier build was made for keeps the state of its runs there,\nand git must not hold it.`);
    assert.ok(beside.body.includes(`let git see the team's files there. ${alone.body}`), beside.body);
    assert.ok(beside.commit.endsWith(`; nothing else\nof .claude/ is.\n\nIt also ignores ${folder}, where the kit an earlier build\nwas made for keeps the state of its runs.`), beside.commit);
  });
}
