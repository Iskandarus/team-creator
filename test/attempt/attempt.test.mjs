import { CLONE, git, removeTempFolders } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { attempt } from '../../live/attempt.mjs';
import { transcriptFolder } from '../../live/rebuild/probe.mjs';
import { copyState } from '../../live/runs/copy.mjs';
import { creatorOf, fakeHome, liveRoot, noProbe, owner, sourceRepo, tableOf } from './support.mjs';

after(removeTempFolders);

const FILES = { 'README.md': '# Fixture\n\nA small tool.\n', 'src/a.js': 'export const a = 1;\n', 'CLAUDE.md': '# Rules\n', '.claude/agents/x.md': '---\nname: x\n---\nAn agent.\n' };
const RECORD = ['spec.json', 'transcript.md', 'turns.json', 'checklist.json', 'checklist.md'];

const startOf = (repo) => ({
  files: git(['ls-files'], repo).split('\n').sort(),
  status: git(['status', '--porcelain', '--untracked-files=all'], repo),
  record: existsSync(join(repo, '.claude', 'autopilot-team.lock.json')),
  autopilot: existsSync(join(repo, '.git', 'autopilot')),
  claude: existsSync(join(repo, 'CLAUDE.md')),
  agents: existsSync(join(repo, '.claude', 'agents')),
});

test('TC-creator-scored-runs-01 two attempts of a named run each build on a fresh copy, move their team and record out and leave the copy, the source and the clone as they were', () => {
  const source = sourceRepo('fixture', FILES);
  const home = fakeHome();
  const root = liveRoot();
  const table = tableOf('fixture', source);
  const starts = [];
  const creator = creatorOf({ home, seen: (repo) => starts.push(startOf(repo)) });
  const sourceBefore = { head: git(['rev-parse', 'HEAD'], source), status: git(['status', '--porcelain'], source) };
  const cloneBefore = git(['status', '--porcelain', '--untracked-files=all'], CLONE);

  const results = [1, 2].map(() => {
    const result = attempt({ run: 'fixture', root, source, home, table, creator, owner, probe: noProbe });
    return { result, state: copyState(result.repo), transcripts: existsSync(transcriptFolder(result.repo, home)) };
  });

  for (const [index, { result, state, transcripts }] of results.entries()) {
    const out = join(root, 'fixture', `attempt-${index + 1}`);
    assert.equal(result.out, out);
    assert.equal(result.failed, false, result.failure);
    for (const file of RECORD) assert.ok(existsSync(join(out, file)), `attempt-${index + 1} lacks ${file}`);
    for (const file of ['autopilot.config.json', '.claude/agents/test-designer.md']) assert.ok(existsSync(join(out, 'team', file)), `attempt-${index + 1}/team lacks ${file}`);
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(out, 'team', 'autopilot.config.json'), 'utf8')).roles), ['core', 'docs']);
    assert.equal(existsSync(join(out, 'team', 'README.md')), false, 'the team holds a product file');
    assert.deepEqual(state, { status: '', branches: 'main', main: result.initial.main, autopilot: false });
    assert.equal(transcripts, false, `attempt-${index + 1} left its transcript folder under the home folder`);
    assert.deepEqual(readdirSync(join(out, 'sessions')), [`${result.session}.jsonl`]);
  }
  assert.equal(starts.length, 2);
  assert.deepEqual(starts[1], { files: ['README.md', 'src/a.js'], status: '', record: false, autopilot: false, claude: false, agents: false });
  assert.deepEqual(starts[1], starts[0]);
  assert.deepEqual(JSON.parse(readFileSync(join(root, 'fixture', 'attempts.json'), 'utf8')).map(({ attempt: number, failed }) => [number, failed]), [[1, false], [2, false]]);
  assert.deepEqual({ head: git(['rev-parse', 'HEAD'], source), status: git(['status', '--porcelain'], source) }, sourceBefore);
  assert.equal(git(['status', '--porcelain', '--untracked-files=all'], CLONE), cloneBefore);
});
