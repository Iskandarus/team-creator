import { describeProfile, forkProfile, lineOf, loopKit, loopProfile, noSuchSource, runDescribe, shippedProfile } from './support.mjs';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { git, projectWithOrigin, removeTempFolders, tempFolder } from '../../support.mjs';
import { buildOn, loopSpec } from '../../build/described-kit/support.mjs';
import { RUN, commandProfile } from '../command-kit/support.mjs';
import { forkKit, hasCreatorFolder, statusOf } from '../kit-check/named-kit.mjs';

after(removeTempFolders);

const SKILL = 'scripts/autopilot/skill.mjs';
const NO_COMMIT = 'a'.repeat(40);
const ONE_LINE = 'must be one line of at most 200 characters with no backtick.';

let loop;
const loopOnce = () => (loop ??= loopKit());

const pinnedAt = (pinOf) => () => {
  const kit = loopOnce();
  return loopProfile(kit, { pin: pinOf(kit) });
};

const UNREADABLE = [
  ['a source that does not exist', () => ({ ...loopProfile(loopOnce()), source: noSuchSource() }), ({ source }) => `the source ${source} does not exist or cannot be read`],
  ['a tag the source does not have', pinnedAt(() => ({ tag: 'v99' })), ({ source }) => `the tag v99 does not exist in ${source}`],
  ['a branch of the source', pinnedAt(() => ({ tag: 'main' })), ({ source }) => `the tag main does not exist in ${source}`],
  ['a commit the source does not have', pinnedAt(() => ({ commit: NO_COMMIT })), ({ source }) => `the commit ${NO_COMMIT} cannot be read from ${source}`],
  ['a fork with no manifest', () => forkProfile(forkKit((tree) => tree.remove('autopilot-kit.json'))), ({ source }) => `the tag v3 of ${source} holds no autopilot-kit.json`],
];

function assertUnreadable(profile, reason) {
  const run = describeProfile(profile);

  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.equal(run.stderr, '');
  assert.equal(run.stdout, lineOf({ ok: false, source: profile.source, pin: profile.pin, reason }));
  assert.deepEqual(run.left, []);
}

for (const [name, profileOf, reasonOf] of UNREADABLE) {
  test(`TC-kit-profile-04 a source or a pin that cannot be read fails in one line naming it: ${name}`, () => {
    const profile = profileOf();

    assertUnreadable(profile, reasonOf(profile));
  });
}

test('a hash of a tree is not read as a commit', () => {
  const kit = loopOnce();
  const tree = git(['rev-parse', `${kit.commit}^{tree}`], kit.bare);

  assertUnreadable(loopProfile(kit, { pin: { commit: tree } }), `the commit ${tree} cannot be read from ${kit.url}`);
});

/** A commit the source `bare` does not hold, named by a tag object that it does. */
function tagOfNoCommit({ bare }) {
  const file = join(tempFolder('kit-profile-tag-'), 'tag');
  writeFileSync(file, `object ${NO_COMMIT}\ntype commit\ntag broken\ntagger t <t@t> 0 +0000\n\nhunter2\n`);
  return git(['hash-object', '-t', 'tag', '-w', file], bare);
}

const NO_COMMIT_TAGS = [
  ['a tree', ({ bare }) => git(['rev-parse', 'main^{tree}'], bare)],
  ['a blob', ({ bare }) => git(['rev-parse', 'main:tasks.md'], bare)],
  ['a commit that cannot be fetched', tagOfNoCommit],
];

for (const [name, objectOf] of NO_COMMIT_TAGS) {
  test(`a listed tag of ${name} is named as one that cannot be read, with a manifest and without`, () => {
    const kit = loopKit();
    git(['update-ref', 'refs/tags/v3', objectOf(kit)], kit.bare);

    for (const profile of [loopProfile(kit, { pin: { tag: 'v3' } }), forkProfile(kit)]) assertUnreadable(profile, `the tag v3 cannot be read from ${kit.url}`);
  });
}

const changed = (change) => () => {
  const profile = shippedProfile({ source: noSuchSource() });
  change(profile);
  return profile;
};

const withStart = (fields) => changed(({ capabilities }) => Object.assign(capabilities.start.commands[0], fields));
const withBoard = (board) => changed(({ capabilities }) => Object.assign(capabilities, { board }));
const withBoardFile = (path) => withBoard({ files: [path] });
const withFields = (fields) => changed((profile) => Object.assign(profile, fields));

const REFUSED = [
  ['no pin', changed((profile) => delete profile.pin), 'pin is missing.'],
  ['a tag and a commit', withFields({ pin: { tag: 'v6', commit: NO_COMMIT } }), 'pin must name a tag or a commit, and only one of them.'],
  ['a commit that is no hash', withFields({ pin: { commit: 'hunter2' } }), 'pin.commit is not a commit: 40 hex digits.'],
  ['a commit for the manifest', withFields({ pin: { commit: NO_COMMIT } }), 'pin must name a tag, since install.way is manifest.'],
  ['a password in the source', withFields({ source: 'https://owner:hunter2@example.org/kit.git' }), 'source holds a secret: name its environment variable instead.'],
  ['no tasks', changed(({ capabilities }) => delete capabilities.tasks), 'capabilities.tasks is missing.'],
  ['a start that is lacked', changed(({ capabilities }) => Object.assign(capabilities, { start: 'lacks' })), 'capabilities.start is part of the core and cannot be lacked.'],
  ['a board of another type', withBoard(true), 'capabilities.board must be the word lacks or an object.'],
  ['a board with only words', withBoard({ words: { done: 'hunter2' } }), 'capabilities.board must name a command or a file.'],
  ['a path above the kit', withBoardFile('../hunter2'), 'capabilities.board.files[0] must be a path inside the kit.'],
  ['an absolute path', withBoardFile('/hunter2'), 'capabilities.board.files[0] must be a path inside the kit.'],
  ['a path of a drive', withBoardFile('C:\\hunter2'), 'capabilities.board.files[0] must be a path inside the kit.'],
  ['a path in the git folder', withBoardFile('.git/hunter2'), 'capabilities.board.files[0] must be a path inside the kit.'],
  ['a run of two lines', withStart({ run: `node ${SKILL} start\nhunter2` }), `capabilities.start.commands[0].run ${ONE_LINE}`],
  ['a run with a backtick', withStart({ run: `node ${SKILL} start \`hunter2\`` }), `capabilities.start.commands[0].run ${ONE_LINE}`],
  ['a run without the name in its held', withStart({ run: `node ${SKILL} hunter2`, held: `${SKILL}: step start` }), 'capabilities.start.commands[0].run does not hold the name in its held.'],
  ['a field that is not known', withFields({ stars: 'hunter2' }), 'stars is not a field.'],
  ['a field whose name is no plain word', withFields({ 'hunter2 hunter2': 'hunter2' }), 'the profile holds a field whose name is not a plain word.'],
  ['a file that is not JSON', () => 'hunter2', 'the file is not valid JSON.'],
];

const OTHERS = [
  ['a profile that is a text', () => '"hunter2"', 'the profile must be an object.'],
  ['a source that is an option', withFields({ source: '--upload-pack=hunter2' }), 'source is not a git address: https, ssh, git or file, or user@host:path.'],
  ['a source that runs a command', withFields({ source: 'ext::sh -c hunter2' }), 'source is not a git address: https, ssh, git or file, or user@host:path.'],
  ['a host that is an option', withFields({ source: 'ssh://-oProxyCommand=hunter2/kit.git' }), 'source is not a git address: https, ssh, git or file, or user@host:path.'],
  ['a source with a control character', withFields({ source: 'https://example.org/hunter2\0.git' }), 'source is not a git address: https, ssh, git or file, or user@host:path.'],
  ['a tag that is an option', withFields({ pin: { tag: '--upload-pack=hunter2' } }), 'pin.tag is not a tag name.'],
  ['a tag that is a refspec', withFields({ pin: { tag: 'v6:refs/heads/hunter2' } }), 'pin.tag is not a tag name.'],
  ['a way that is not known', withFields({ install: { way: 'hunter2' } }), 'install.way must be one of manifest, copy, command.'],
  ['an installer that is not named', withFields({ install: { way: 'command' } }), 'install.run is missing.'],
  ['an installer beside the manifest', withFields({ install: { way: 'manifest', run: 'hunter2' } }), 'install.run is only for install.way command.'],
  ['a list of another type', withFields({ beyond: 'hunter2' }), 'beyond must be a list.'],
  ['a capability that is not known', changed(({ capabilities }) => Object.assign(capabilities, { steps: 'hunter2' })), 'capabilities.steps is not a field.'],
  ['a start with files alone', changed(({ capabilities }) => Object.assign(capabilities, { start: { files: ['hunter2'] } })), 'capabilities.start.commands is missing.'],
  ['a git folder in another case', withBoardFile('sub/.GIT/hunter2'), 'capabilities.board.files[0] must be a path inside the kit.'],
  ['a path of a pattern', withBoardFile('hunter2/*'), 'capabilities.board.files[0] must be a path inside the kit.'],
  ['a form that is not known', withBoardFile(`${SKILL}: hunter2 start`), 'capabilities.board.files[0] must name a step, an export, a command or a text after the path of a file.'],
  ['a name that is only part of a word', withStart({ run: `node ${SKILL} start-hunter2` }), 'capabilities.start.commands[0].run does not hold the name in its held.'],
  ['a word of two lines', withBoard({ files: ['a'], words: { done: 'Done\u2028hunter2' } }), `capabilities.board.words.done ${ONE_LINE}`],
  ['a text of 201 characters', withBoard({ files: ['a'], words: { done: 'x'.repeat(201) } }), `capabilities.board.words.done ${ONE_LINE}`],
];

const NO_ADDRESS = 'source is not a git address: https, ssh, git or file, or user@host:path.';
const NO_PATH = 'capabilities.board.files[0] must be a path inside the kit.';

const DISGUISED = [
  ['a run that changes direction', withStart({ run: `node ${SKILL} start \u202ehunter2` }), `capabilities.start.commands[0].run ${ONE_LINE}`],
  ['a run with a space of no width', withStart({ run: `node ${SKILL} start \u200bhunter2` }), `capabilities.start.commands[0].run ${ONE_LINE}`],
  ['a run with a lone surrogate', withStart({ run: `node ${SKILL} start \ud800hunter2` }), `capabilities.start.commands[0].run ${ONE_LINE}`],
  ['a source that changes direction', changed((profile) => Object.assign(profile, { source: `${profile.source}\u202ehunter2` })), NO_ADDRESS],
  ['a path with a backtick', withBoardFile('hunter2`'), NO_PATH],
  ['a path that is an option', withBoardFile('-rf'), NO_PATH],
  ['a path with a part that is an option', withBoardFile('docs/-x'), NO_PATH],
  ['a path above the kit with a space after it', withBoardFile('.. '), NO_PATH],
  ['a path after a space', withBoardFile(' a'), NO_PATH],
];

const withBeyond = (fields) => withFields({ beyond: [{ name: 'a', sentence: 'b', run: 'c', held: 'd', ...fields }] });

const DISGUISED_TOO = [
  ['a name that changes direction', withBeyond({ name: 'a\u2066hunter2' }), `beyond[0].name ${ONE_LINE}`],
  ['a sentence with a mark of no width', withBeyond({ sentence: 'b\ufeffhunter2' }), `beyond[0].sentence ${ONE_LINE}`],
  ['a word with the second half of a pair alone', withBoard({ files: ['a'], words: { done: 'Done\udc00' } }), `capabilities.board.words.done ${ONE_LINE}`],
  ['an item whose text changes direction', withBoardFile('a: text \u202ehunter2'), `capabilities.board.files[0] ${ONE_LINE}`],
  ['a source with a lone surrogate', changed((profile) => Object.assign(profile, { source: `${profile.source}\ud800hunter2` })), NO_ADDRESS],
  ['a source with a backtick', changed((profile) => Object.assign(profile, { source: `${profile.source}\`hunter2` })), NO_ADDRESS],
  ['a folder with a space after its name', withBoardFile('docs /hunter2'), NO_PATH],
];

function assertRefused(run, line) {
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.equal(run.stderr, '');
  assert.equal(run.stdout, lineOf({ ok: false, reason: `kit profile: ${line}` }));
  assert.equal(run.stdout.includes('hunter2'), false);
  assert.deepEqual(run.left, []);
}

for (const [name, profileOf, line] of REFUSED) {
  test(`TC-kit-profile-05 a profile that does not fit is refused naming the field and no value: ${name}`, () => {
    assertRefused(describeProfile(profileOf()), line);
  });
}

test('TC-kit-profile-05 a profile that does not fit is refused naming the field and no value: no file', () => {
  assertRefused(runDescribe(['--profile', join(tempFolder('kit-profile-file-'), 'hunter2.json')]), 'the file cannot be read.');
});

for (const [name, profileOf, line] of OTHERS) {
  test(`a profile is refused too for ${name}`, () => {
    assertRefused(describeProfile(profileOf()), line);
  });
}

test('a text of 200 characters and a name between quotes fit', () => {
  const profile = shippedProfile({ source: noSuchSource() });
  profile.capabilities.board.words.done = 'x'.repeat(200);
  profile.capabilities.start.commands[0].run = `node ${SKILL} "start"`;

  assertUnreadable(profile, `the source ${profile.source} does not exist or cannot be read`);
});

for (const [name, profileOf, line] of DISGUISED) {
  test(`TC-kit-profile-07 a command, a path or a source that reads differently from what it is is refused: ${name}`, () => {
    assertRefused(describeProfile(profileOf()), line);
  });
}

for (const [name, profileOf, line] of DISGUISED_TOO) {
  test(`what reads differently from what it is is refused too in ${name}`, () => {
    assertRefused(describeProfile(profileOf()), line);
  });
}

test('a path with a space and a hyphen inside a name, and a text with a whole pair of surrogates, fit', () => {
  const profile = withBoard({ files: ['my docs/a-b - c.md'], words: { done: 'Done \u{1f600}' } })();

  assertUnreadable(profile, `the source ${profile.source} does not exist or cannot be read`);
});

const commandWith = (install, pin = { tag: 'v3' }) => () => ({ ...commandProfile({ url: noSuchSource() }), pin, install: { way: 'command', run: RUN, ...install } });

const FAULTY_INSTALLS = [
  ['an installer that does not name the version of its tag', commandWith({ run: 'kit-install --yes hunter2' }), 'install.run does not name the version of pin.'],
  ['an installer pinned by a commit', commandWith({ run: 'kit-install v3 --yes hunter2' }, { commit: NO_COMMIT }), 'pin must name a tag, since install.way is command.'],
  ['a step outside the project with a backtick', commandWith({ outside: ['a`b hunter2'] }), `install.outside[0] ${ONE_LINE}`],
  ['an install field that is not known', commandWith({ global: 'hunter2' }), 'install.global is not a field.'],
];

for (const [name, profileOf, line] of FAULTY_INSTALLS) {
  test(`TC-kit-installer-setup-05 a faulty install is refused by the check and by the build with nothing fetched and no value printed: ${name}`, () => {
    const profile = profileOf();
    const { repo } = projectWithOrigin();

    assertRefused(describeProfile(profile), line);
    const built = buildOn(repo, loopSpec({ source: profile.source, ...(profile.pin.tag === undefined ? { commit: profile.pin.commit } : { ref: profile.pin.tag }), profile }));
    assert.deepEqual([built.status, built.stdout, built.stderr, built.left], [1, '', `kit profile: ${line}\n`, []]);
    assert.deepEqual([statusOf(repo), hasCreatorFolder(repo)], ['', false]);
  });
}

test('an installer names the version of its tag with or without its v, after an at or an equals sign', () => {
  for (const run of ['kit-install 3 --yes', 'npx kit@v3', 'uvx kit==3', 'kit-install --version="v3"']) {
    const profile = commandWith({ run })();

    assertUnreadable(profile, `the source ${profile.source} does not exist or cannot be read`);
  }
});

const ENTRY = '- [ ] {title}';
const NEEDS_FILE = 'capabilities.tasks.entry needs a plain file under capabilities.tasks.files.';

/** The loop profile of a kit that is not there, with `tasks` and `roadmap` as its capabilities. */
function listedIn(tasks, roadmap = 'lacks') {
  const profile = loopProfile({ url: noSuchSource(), commit: NO_COMMIT });
  return { ...profile, capabilities: { ...profile.capabilities, tasks, roadmap } };
}

const FAULTY_ENTRIES = [
  ['an entry with no title in it', { files: ['tasks.md'], entry: 'hunter2' }, 'capabilities.tasks.entry must hold {title}.'],
  ['a task list in a folder', { files: ['lists/'], entry: ENTRY }, NEEDS_FILE],
  ['a task list in a text of a file', { files: ['tasks.md: text hunter2'], entry: ENTRY }, NEEDS_FILE],
  ['a task list read by a command alone', { commands: [{ run: './loop.sh next', held: 'loop.sh' }], entry: ENTRY }, NEEDS_FILE],
  ['an entry of two lines', { files: ['tasks.md'], entry: '- {title}\nhunter2' }, `capabilities.tasks.entry ${ONE_LINE}`],
  ['an entry of the roadmap', { files: ['tasks.md'] }, 'capabilities.roadmap.entry is not a field.', { files: ['tasks.md'], entry: '- {title}' }],
  ['an entry where a task is an issue', { files: ['tasks.md'], words: { task: 'issue' }, entry: ENTRY }, 'capabilities.tasks.entry is for a task list in a file, and words.task is issue.'],
];

for (const [name, tasks, line, roadmap] of FAULTY_ENTRIES) {
  test(`TC-kit-task-list-setup-02 an entry line that does not fit is refused by the check and by the build with nothing fetched and no value printed: ${name}`, () => {
    const profile = listedIn(tasks, roadmap);
    const { repo } = projectWithOrigin();

    assertRefused(describeProfile(profile), line);
    const built = buildOn(repo, loopSpec({ source: profile.source, commit: profile.pin.commit, profile }));
    assert.deepEqual([built.status, built.stdout, built.stderr, built.left], [1, '', `kit profile: ${line}\n`, []]);
    assert.deepEqual([statusOf(repo), hasCreatorFolder(repo), git(['branch', '--list', '--format=%(refname:short)'], repo)], ['', false, 'main']);
  });
}
