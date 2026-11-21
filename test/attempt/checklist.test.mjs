import { removeTempFolders, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { LINE_IDS } from '../../compare/lines/index.mjs';
import { readReference } from '../../compare/reference.mjs';
import { scoreOf } from '../../compare/score.mjs';
import { teamOn } from '../../compare/team.mjs';
import { BAR, CAUSES, checklistMarkdown, checklistOf, passes } from '../../live/runs/checklist.mjs';
import { BRANCH, editOnBranch, renderedTeam } from '../compare/support.mjs';
import { runFolder } from './support.mjs';

after(removeTempFolders);

const NARROW = ['node', '--test', 'scripts/form/', 'scripts/design/', 'scripts/qa/'];

const referenceOf = (change) => readReference(join(runFolder('fixture', { reference: change }), 'reference.json'), LINE_IDS);

const rowOf = (markdown, id) => markdown.split('\n').find((line) => line.startsWith(`| ${id} |`) && line.split('|').length === 7);

test('TC-creator-scored-runs-04 the checklist gives the score and every line below same with its verdict, note and cause', () => {
  const spec = specOf('worked-example');
  spec.checks.always = [{ run: NARROW }];
  const repo = renderedTeam(spec);
  const reference = referenceOf((raw) => raw);
  const team = teamOn(repo, BRANCH);
  const plain = checklistOf({ reference, team });
  const below = plain.below.map(({ id }) => id).filter((id) => id !== 'L22');
  const [acceptedId, namedId] = below;
  const accepted = [{ id: acceptedId, reason: 'a follow-up', date: '2026-11-21' }];
  const causes = { [namedId]: { cause: 'facts', why: 'the facts do not say it' } };

  const checklist = checklistOf({ reference, team, accepted, causes });
  const markdown = checklistMarkdown(checklist, { run: 'fixture', attempt: 1 });

  assert.match(markdown, new RegExp(`^Score ${checklist.scored.score}: ${checklist.scored.points} of 62 points over 31 lines .*; the bar is 95: (pass|fail)\\.`, 'm'));
  assert.ok(checklist.below.length >= 3, JSON.stringify(checklist.below));
  for (const line of checklist.below) {
    assert.ok(CAUSES.includes(line.cause), `${line.id}: ${line.cause}`);
    const row = rowOf(markdown, line.id);
    assert.ok(row, `the checklist lacks a row for ${line.id}`);
    assert.ok(row.includes(` ${line.verdict} | `) && row.includes(line.note.replace(/\|/g, '\\|')) && row.includes(`| ${line.cause}`), row);
  }
  assert.deepEqual(checklist.scored.lines.filter(({ verdict }) => verdict === 'same').map(({ id }) => id).filter((id) => rowOf(markdown, id)), []);
  assert.match(rowOf(markdown, 'L22'), /^\| L22 \| Always checks \| close \| node --test scripts\/\*\*\/\*\.test\.mjs is not run \| creator \|$/);
  assert.match(rowOf(markdown, acceptedId), /\| accepted: a follow-up \|$/);
  assert.match(rowOf(markdown, namedId), /\| facts: the facts do not say it \|$/);
});

test('TC-creator-scored-runs-04 the bar over 31 lines: 3 close is 59 of 62, 95, and passes; 1 missing and 2 close or 4 close is 58 of 62, 94, and fails', () => {
  const over = (others) => [...others, ...Array(31 - others.length).fill('same')];

  assert.equal(BAR, 95);
  assert.deepEqual([scoreOf(over(['close', 'close', 'close'])), passes(scoreOf(over(['close', 'close', 'close'])))], [95, true]);
  assert.deepEqual([scoreOf(over(['missing', 'close'])), passes(scoreOf(over(['missing', 'close'])))], [95, true]);
  assert.deepEqual([scoreOf(over(['missing', 'close', 'close'])), passes(scoreOf(over(['missing', 'close', 'close'])))], [94, false]);
  assert.deepEqual([scoreOf(over(['close', 'close', 'close', 'close'])), passes(scoreOf(over(['close', 'close', 'close', 'close'])))], [94, false]);
});

test('TC-creator-scored-runs-04 lines that want nothing on both sides are same: no testers and no device, no security paths, no test case folders, no strings rule', () => {
  const repo = renderedTeam(specOf('go-cli'));
  const team = teamOn(repo, BRANCH);
  team.config.testCases.folders = [];
  const reference = referenceOf((raw) => {
    raw.roles.testers = {};
    raw.roles.deviceCheck = { kind: 'none' };
    raw.tools.testerMcp = null;
    raw.cycle.desktopPaths = [];
    raw.checks.securityPaths = [];
    raw.checks.testCaseFolders = [];
    raw.language.strings = [];
    raw.language.owner = 'English';
    return raw;
  });

  const { scored } = checklistOf({ reference, team });

  const verdicts = Object.fromEntries(scored.lines.map(({ id, verdict, note }) => [id, `${verdict}${note ? `: ${note}` : ''}`]));
  for (const id of ['L04', 'L08', 'L18', 'L24', 'L25', 'L29']) assert.equal(verdicts[id], 'same', `${id} is ${verdicts[id]}`);
});

test('TC-creator-scored-runs-04 a team that has what the reference wants none of is close on that line, never same', () => {
  const team = teamOn(renderedTeam(specOf('worked-example')), BRANCH);
  const reference = referenceOf((raw) => {
    raw.roles.testers = {};
    raw.roles.deviceCheck = { kind: 'none' };
    raw.cycle.desktopPaths = [];
    raw.checks.securityPaths = [];
    raw.checks.testCaseFolders = [];
    raw.language.strings = [];
    return raw;
  });

  const { scored } = checklistOf({ reference, team });

  const verdicts = Object.fromEntries(scored.lines.map(({ id, verdict }) => [id, verdict]));
  assert.deepEqual(['L04', 'L18', 'L24', 'L25', 'L29'].map((id) => `${id} ${verdicts[id]}`), ['L04 close', 'L18 close', 'L24 close', 'L25 close', 'L29 close']);
});

test('TC-creator-scored-runs-04 the strings rule takes a project of its own Russian files, and reads a kept file as the rule when the creator kept it', () => {
  const repo = renderedTeam(specOf('go-cli'));
  editOnBranch(repo, 'CLAUDE.md', (text) => `${text}- **Russian only in \`front-end/src/locales/ru.ts\` and \`src-tauri/src/i18n.rs\`**: no interface string in code.\n`);
  const team = teamOn(repo, BRANCH);
  const strings = (change) => checklistOf({ reference: referenceOf((raw) => change({ ...raw, language: { ...raw.language, owner: 'English', strings: ['locales/ru.ts', 'i18n.rs'] } })), team }).scored.lines.find(({ id }) => id === 'L29');

  assert.equal(strings((raw) => raw).verdict, 'same');
  assert.equal(checklistOf({ reference: referenceOf((raw) => ({ ...raw, language: { ...raw.language, strings: ['ARB'] } })), team }).scored.lines.find(({ id }) => id === 'L29').verdict, 'close');

  team.written = team.written.filter((path) => path !== 'CLAUDE.md');
  assert.equal(strings((raw) => raw).verdict, 'missing');
  assert.equal(strings((raw) => ({ ...raw, notes: { kept: ['CLAUDE.md'] } })).verdict, 'same');
  const english = (notes) => checklistOf({ reference: referenceOf((raw) => ({ ...raw, notes, language: { ...raw.language, owner: 'English' } })), team }).scored.lines.find(({ id }) => id === 'L28').verdict;
  assert.deepEqual([english({}), english({ kept: ['CLAUDE.md'] })], ['missing', 'same']);
});

const verdictsOf = (reference, team) => Object.fromEntries(checklistOf({ reference, team }).scored.lines.map(({ id, verdict }) => [id, verdict]));

test('TC-creator-scored-runs-04 the language rules count in the rules file the creator writes or a kept file, never in an agent file or a README it wrote', () => {
  const repo = renderedTeam(specOf('go-cli'));
  const rules = '- **Everything that goes into git is English**.\n- **Russian only in `locales/ru.ts`**: no interface string in code.\n';
  editOnBranch(repo, 'CLAUDE.md', (text) => text.replace(/Everything that goes into git is English/g, 'Git holds English'));
  editOnBranch(repo, '.claude/agents/reviewer.md', (text) => `${text}${rules}`);
  editOnBranch(repo, 'README.md', (text) => `${text}${rules}`);
  const team = teamOn(repo, BRANCH);
  const reference = (notes) => referenceOf((raw) => ({ ...raw, notes, language: { ...raw.language, owner: 'English', strings: ['locales/ru.ts'] } }));
  const languageLines = (verdicts) => ['L28', 'L29'].map((id) => `${id} ${verdicts[id]}`);

  assert.ok(['CLAUDE.md', '.claude/agents/reviewer.md', 'README.md'].every((path) => team.written.includes(path)), team.written.join(', '));
  assert.deepEqual(languageLines(verdictsOf(reference({}), team)), ['L28 missing', 'L29 missing']);
  assert.deepEqual(languageLines(verdictsOf(reference({ kept: ['README.md'] }), team)), ['L28 same', 'L29 same']);
});

test('TC-creator-scored-runs-04 the ARB strings rule is same only with the ARB file and the no-interface-string rule both, and close with either alone', () => {
  const repo = renderedTeam(specOf('go-cli'));
  const reference = referenceOf((raw) => ({ ...raw, language: { ...raw.language, owner: 'English' } }));
  const start = teamOn(repo, BRANCH).textAt('CLAUDE.md');
  const withRule = (rule) => {
    editOnBranch(repo, 'CLAUDE.md', () => `${start}${rule}\n`);
    return verdictsOf(reference, teamOn(repo, BRANCH)).L29;
  };

  assert.deepEqual(
    [withRule('- **Russian only in the ARB file.**'), withRule('- **No interface string in code.**'), withRule('- **Russian lives in the ARB file**: no interface string in code.'), withRule('- No interface string in code; Russian lives only in `lib/l10n/app_ru.arb`.'), withRule('- No interface string in code; Russian lives only in `lib/l10n/barb.dart`.')],
    ['close', 'close', 'same', 'same', 'close'],
  );
});
