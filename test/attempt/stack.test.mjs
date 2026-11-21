import { git, removeTempFolders, specOf, tempFolder } from '../support.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { gitBytes } from '../../build/git.mjs';
import { keptFindings } from '../../compare/files/kept.mjs';
import { stackFindings, teamFilesOn } from '../../compare/files/stack.mjs';
import { BASE, BRANCH, regate, renderTeam } from '../../compare/gate.mjs';
import { attemptChecklist, checklistMarkdown } from '../../live/runs/checklist.mjs';
import { RUNS } from '../../live/runs/table.mjs';
import { runScore } from '../compare/support.mjs';
import { runFolder, sourceRepo } from './support.mjs';

after(removeTempFolders);

const WORDS = {
  'agent-office-empty': ['emulator', 'adb', 'Android', 'Supabase', 'pen.dev', 'TDLib'],
  'secretgram-description': ['Supabase', 'pen.dev'],
  'pdm-no-team': ['Flutter', 'dart', 'ARB', 'emulator', 'adb', 'Supabase', 'pen.dev', 'TDLib'],
  'pdm-own-claude': ['Flutter', 'dart', 'ARB', 'emulator', 'adb', 'Supabase', 'pen.dev', 'TDLib'],
  'tgrm-rebuild-client': [],
};

const QA_DESKTOP = ['---', 'name: qa-desktop', 'description: Checks the Tauri app on Windows', 'tools: Read, Grep, Glob, Bash', 'model: sonnet', '---', '', '# qa-desktop', '', 'You check the desktop build of the app.', '', 'Run `flutter test` before the report.', ''].join('\n');

const PDM_OWN = { 'CLAUDE.md': '# Photo Duplicates Manager\r\n\r\nThe rules of the work.\r\n', '.claude/skills/deploy-wiring/SKILL.md': '---\nname: deploy-wiring\n---\nWire a deploy.\n', '.github/workflows/claude.yml': 'name: claude\r\n' };
const KEPT = Object.keys(PDM_OWN);

function commitOn(repo, branch, change) {
  git(['switch', '-q', '-c', branch], repo);
  change(repo);
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'Change the branch'], repo);
  git(['switch', '-q', 'main'], repo);
}

const write = (repo, path, text) => {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), text);
};

test('TC-creator-scored-runs-05 each run names the stack words its team must not hold', () => {
  for (const [name, words] of Object.entries(WORDS)) assert.deepEqual(RUNS[name].forbidden, words, name);
});

test('TC-creator-scored-runs-05 a pdm-no-team team whose qa-desktop.md says flutter test on line 12 fails naming the file, the line and the word; a team without the words passes', () => {
  const repo = renderTeam(specOf('go-cli'), tempFolder('stack-team-'));
  const run = { ...RUNS['pdm-no-team'], folder: runFolder('pdm-no-team') };
  const clean = attemptChecklist(run, repo);
  assert.deepEqual(clean.stack, []);

  git(['branch', '-q', '-m', BRANCH, 'creator/clean'], repo);
  commitOn(repo, BRANCH, () => {
    git(['merge', '-q', '--ff-only', 'creator/clean'], repo);
    write(repo, '.claude/agents/qa-desktop.md', QA_DESKTOP);
  });

  const checked = attemptChecklist(run, repo);

  assert.deepEqual(checked.stack, ['.claude/agents/qa-desktop.md:12 flutter']);
  assert.equal(checked.pass, false);
  assert.match(checklistMarkdown(checked, { run: run.name, attempt: 1 }), /Stack words: \.claude\/agents\/qa-desktop\.md:12 flutter\./);
  assert.deepEqual(stackFindings([{ path: 'a.md', text: 'Dart and dart.\nno darts here: dartboard' }], ['dart']), ['a.md:1 Dart', 'a.md:1 dart', 'a.md:2 darts']);
});

test('TC-creator-scored-runs-05 for pdm-own-claude a modified or deleted kept file fails naming it, and only added files with the three .gitignore lines pass', () => {
  const repo = sourceRepo('photo-duplicates-manager', { ...PDM_OWN, '.gitignore': 'node_modules/\n.claude/*\n!.claude/skills/\n' });
  commitOn(repo, 'creator/modified', () => write(repo, 'CLAUDE.md', '# Overwritten\n'));
  commitOn(repo, 'creator/deleted', () => rmSync(join(repo, '.claude', 'skills', 'deploy-wiring', 'SKILL.md')));
  commitOn(repo, 'creator/added', () => {
    write(repo, '.claude/agents/backend.md', '# backend\n');
    write(repo, '.gitignore', `${readFileSync(join(repo, '.gitignore'), 'utf8')}!.claude/agents/\n!.claude/settings.json\n!.claude/autopilot-team.lock.json\n`);
  });
  commitOn(repo, 'creator/more', () => write(repo, '.gitignore', `${readFileSync(join(repo, '.gitignore'), 'utf8')}!.claude/\n`));

  const findings = (branch) => keptFindings(repo, { branch, kept: KEPT });

  assert.deepEqual(findings('creator/modified'), ['CLAUDE.md is modified']);
  assert.deepEqual(findings('creator/deleted'), ['.claude/skills/deploy-wiring/SKILL.md is deleted']);
  assert.deepEqual(findings('creator/added'), []);
  assert.deepEqual(findings('creator/more'), ['.gitignore gains !.claude/']);
  assert.deepEqual(teamFilesOn(repo, 'creator/added').map(({ path }) => path), ['.claude/agents/backend.md', '.gitignore']);
});

test('TC-creator-scored-runs-05 the stack check reads only the lines a team adds to a file it modifies', () => {
  const repo = sourceRepo('photo-duplicates-manager', { '.gitignore': 'node_modules/\n# Flutter leftovers\nbuild/\n' });
  commitOn(repo, BRANCH, () => {
    write(repo, '.gitignore', 'node_modules/\n# Flutter leftovers\n!.claude/agents/\nbuild/\n# adb logs\n');
    write(repo, '.claude/agents/backend.md', '# backend\n\nNo Flutter here.\n');
  });

  const findings = stackFindings(teamFilesOn(repo, BRANCH), RUNS['pdm-no-team'].forbidden);

  assert.deepEqual(findings, ['.claude/agents/backend.md:3 Flutter', '.gitignore:5 adb']);
});

function ownClaudeRun() {
  const run = join(tempFolder('gate-own-'), 'pdm-own-claude');
  mkdirSync(run);
  for (const [path, text] of Object.entries(PDM_OWN)) write(join(run, BASE), path, text);
  const reference = JSON.parse(readFileSync(join(runFolder('pdm-own-claude'), 'reference.json'), 'utf8'));
  reference.notes = { rules: ['The core only answers.'], firstTasks: ['The existing issues.'], kept: KEPT };
  writeFileSync(join(run, 'reference.json'), JSON.stringify(reference, null, 2));
  writeFileSync(join(run, 'spec.json'), JSON.stringify(specOf('go-cli')));
  const repo = renderTeam(specOf('go-cli'), tempFolder('gate-own-record-'), join(run, BASE));
  const scored = runScore(['--reference', join(run, 'reference.json'), '--team', repo, '--branch', BRANCH, '--out', run]);
  assert.match(scored.stdout, /^score \d+/m, scored.stderr);
  return run;
}

test('TC-creator-scored-runs-05 the gate builds pdm-own-claude on its recorded base files and leaves them byte-identical; a build that overwrites one fails naming it', () => {
  const run = ownClaudeRun();
  let shown;
  const keep = (spec, folder, base) => {
    const repo = renderTeam(spec, folder, base);
    shown = Object.fromEntries(KEPT.map((path) => [path, gitBytes(['show', `${BRANCH}:${path}`], repo)?.toString('utf8')]));
    return repo;
  };

  const kept = regate(run, { render: keep });

  assert.equal(kept.ok, true, kept.said);
  assert.deepEqual([kept.stack, kept.kept], [[], []]);
  assert.deepEqual(shown, PDM_OWN);

  const overwrite = (spec, folder, base) => {
    const repo = renderTeam(spec, folder, base);
    git(['switch', '-q', BRANCH], repo);
    writeFileSync(join(repo, 'CLAUDE.md'), '# Overwritten\n');
    git(['commit', '-q', '-am', 'Overwrite CLAUDE.md'], repo);
    git(['switch', '-q', 'main'], repo);
    return repo;
  };

  const broken = regate(run, { render: overwrite });

  assert.equal(broken.ok, false);
  assert.deepEqual(broken.kept, ['CLAUDE.md is modified', 'CLAUDE.md differs from the recorded base file']);
  assert.match(broken.said, /CLAUDE\.md is modified; CLAUDE\.md differs from the recorded base file/);
});
