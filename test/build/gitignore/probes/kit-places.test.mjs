import { commonDir, git, removeTempFolders, runBuild, specOf, tempFolder } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { placesOf } from '../../../../build/kit-lines.mjs';
import { teamCommits } from '../../../../build/render/kit/commits.mjs';
import { CLAUDE_LINES, RULES_LINE, SKILLS_LINE, STATE_LINE, built, faultEnv, projectWith, textIn } from '../support.mjs';

after(removeTempFolders);

const IGNORES_CLAUDE = '.claude/*\n';

function write(repo, path, text = 'private\n') {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), text);
}

/** A repository at `path` of the project with one file nobody committed. */
function repositoryAt(repo, path) {
  write(repo, `${path}/notes.md`);
  git(['init', '-q'], join(repo, path));
}

/** The rules folder as a link to an empty folder outside the project. */
function linkRules(repo) {
  mkdirSync(join(repo, '.claude'));
  symlinkSync(tempFolder('outside-'), join(repo, '.claude', 'rules'), 'junction');
}

function submoduleAt(repo, path) {
  git(['update-index', '--add', '--cacheinfo', `160000,${git(['rev-parse', 'main'], repo)},${path}`], repo);
  git(['commit', '-q', '-m', 'Add a submodule'], repo);
}

const SITUATIONS = [
  ['a private file deeper in the rules folder', (repo) => write(repo, '.claude/rules/own/mine.md'), [SKILLS_LINE]],
  ['a private file whose name git reads as a pattern that matches a tracked one', (repo) => {
    write(repo, '.claude/rules/a.md');
    git(['add', '-f', '.claude/rules/a.md'], repo);
    git(['commit', '-q', '-m', 'Share a rule'], repo);
    write(repo, '.claude/rules/[a].md');
  }, [SKILLS_LINE]],
  ['a repository of the owner in the skills folder', (repo) => repositoryAt(repo, '.claude/skills/own'), [RULES_LINE]],
  ['a rules folder that is a link', linkRules, [SKILLS_LINE]],
  ['a skills folder that is a submodule', (repo) => submoduleAt(repo, '.claude/skills'), [RULES_LINE]],
  ['a submodule inside the skills folder', (repo) => {
    submoduleAt(repo, '.claude/skills/shared');
    write(repo, '.claude/skills/shared/SKILL.md');
  }, [RULES_LINE, SKILLS_LINE]],
  ['a rule the project tracks', (repo) => {
    write(repo, '.claude/rules/ours.md');
    git(['add', '-f', '.claude/rules/ours.md'], repo);
    git(['commit', '-q', '-m', 'Share a rule'], repo);
  }, [RULES_LINE, SKILLS_LINE]],
];

for (const [label, prepare, opened] of SITUATIONS) {
  test(`the build opens only the folders of the kit git can answer for and that hold no private file: ${label}`, () => {
    const { repo } = projectWith(IGNORES_CLAUDE);
    prepare(repo);

    const added = [...CLAUDE_LINES, ...opened, STATE_LINE];

    assert.deepEqual(built(repo).gitignoreAdded, added);
    assert.equal(textIn(repo), `${IGNORES_CLAUDE}${added.map((line) => `${line}\n`).join('')}`);
  });
}

test('a file another line of the project keeps ignored does not keep the line of its folder out, and stays ignored', () => {
  const { repo } = projectWith(`.DS_Store\n${IGNORES_CLAUDE}`);
  write(repo, '.claude/rules/.DS_Store');

  assert.deepEqual(built(repo).gitignoreAdded, [...CLAUDE_LINES, RULES_LINE, SKILLS_LINE, STATE_LINE]);
  assert.equal(git(['check-ignore', '.claude/rules/.DS_Store'], repo), '.claude/rules/.DS_Store');
});

test('a private file the owner named in .git/info/exclude before the build does not keep the line of its folder out, and stays ignored', () => {
  const { repo } = projectWith(IGNORES_CLAUDE);
  write(repo, '.claude/rules/mine.md');
  write(commonDir(repo), 'info/exclude', '.claude/rules/mine.md\n');

  assert.deepEqual(built(repo).gitignoreAdded, [...CLAUDE_LINES, RULES_LINE, SKILLS_LINE, STATE_LINE]);
  assert.equal(git(['check-ignore', '.claude/rules/mine.md'], repo), '.claude/rules/mine.md');
});

/** The git subcommands of a go-cli build in a project with `ignores`, in their order. */
function gitCallsOf(ignores) {
  const { repo } = projectWith(ignores);
  const file = join(tempFolder('trace-'), 'calls');
  assert.equal(runBuild(specOf('go-cli'), repo, faultEnv('trace', { CREATOR_GIT_TRACE: file })).status, 0);
  return readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line).args.find((arg) => !arg.startsWith('-')));
}

test("the lines for the kit's folders take no git call of their own", () => {
  assert.deepEqual(gitCallsOf(IGNORES_CLAUDE), gitCallsOf(`${IGNORES_CLAUDE}${RULES_LINE}\n${SKILLS_LINE}\n`));
});

test('the places of a kit come from the list of its files, a folder it adds later and a file of its own there among them', () => {
  const ships = ['scripts/run.mjs', '.claude/skills/a/SKILL.md', '.claude/hooks/start.mjs', '.claude/skills/b/SKILL.md', '.claude/notes.md'];

  assert.deepEqual(placesOf(ships).map(({ line, paths }) => [line, paths.length]), [['!.claude/hooks/', 1], ['!.claude/notes.md', 1], [SKILLS_LINE, 2]]);
});

const SEES_TEAM = "Let git see the team's files under .claude/\n\nThe project's .gitignore ignores .claude/*, so the agents, the settings\nand the creator's record are made visible to git by name";
const SEES_RULES = '!.claude/rules/ lets git see\nthe files of the kit there, which the setup installs.';

const MESSAGES = [
  [[...CLAUDE_LINES, RULES_LINE], `${SEES_TEAM}.\n\n${SEES_RULES}`],
  [[RULES_LINE, SKILLS_LINE], "Let git see the kit's files under .claude/\n\n!.claude/rules/ and !.claude/skills/ let git see\nthe files of the kit there, which the setup installs."],
  [CLAUDE_LINES, `${SEES_TEAM}; nothing else\nof .claude/ is.`],
];

for (const [lines, message] of MESSAGES) {
  test(`the commit of .gitignore says what its lines show: ${lines.join(' ')}`, () => {
    assert.equal(teamCommits(lines)[0].message, message);
    assert.ok(teamCommits([...lines, STATE_LINE])[0].message.startsWith(`${message}\n\nIt also ignores .autopilot/`));
  });
}
