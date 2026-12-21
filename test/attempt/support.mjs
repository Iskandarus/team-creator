// The fixtures of the attempt's cases: source repositories with the team paths of the real ones, a run folder with facts and a reference, and the creator and the stand-in as functions that run the real build and propose steps with a fixed spec.

import { CLONE, TEMP, git, pinnedKitEnvironment, specOf, tempFolder } from '../support.mjs';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { transcriptFolder } from '../../live/rebuild/probe.mjs';
import { START } from '../../live/runs/table.mjs';

export const ATTEMPT = join(CLONE, 'live', 'attempt.mjs');
const BUILD = join(CLONE, 'build', 'build.mjs');
const PROPOSE = join(CLONE, 'build', 'propose.mjs');
const REFERENCE = join(CLONE, 'runs', 'tgrm-rebuild-client', 'reference.json');

export const SUMMARY = ['Here is the team.', '', '**Roles**', '- core writes the code because it is a Go tool', '', 'Shall I build it?'].join('\n');

/** A git repository at `<temp>/<name>` with `files` in one commit, `untracked` beside them, and a bare origin. */
export function sourceRepo(name, files, untracked = {}) {
  const folder = tempFolder('attempt-source-');
  const repo = join(folder, name);
  mkdirSync(repo);
  git(['init', '-q', '-b', 'main'], repo);
  for (const [key, value] of [['user.name', 'Test Owner'], ['user.email', 'owner@example.com'], ['core.autocrlf', 'false']]) git(['config', key, value], repo);
  for (const [path, text] of Object.entries({ ...files, ...untracked })) {
    mkdirSync(join(repo, dirname(path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  git(['add', '--', ...Object.keys(files)], repo);
  git(['commit', '-q', '-m', 'Start the project'], repo);
  git(['init', '-q', '--bare', join(folder, 'origin.git')], folder);
  git(['remote', 'add', 'origin', join(folder, 'origin.git')], repo);
  return repo;
}

/** A run folder holding facts, the recorded tgrm reference and, when given, causes. */
export function runFolder(name, { reference = (raw) => raw, causes = null } = {}) {
  const folder = join(tempFolder('attempt-runs-'), name);
  mkdirSync(folder);
  writeFileSync(join(folder, 'answers.md'), '# Facts\n\n- F01. The project is a small tool.\n');
  writeFileSync(join(folder, 'reference.json'), JSON.stringify(reference(JSON.parse(readFileSync(REFERENCE, 'utf8'))), null, 2));
  if (causes) writeFileSync(join(folder, 'causes.json'), JSON.stringify(causes));
  return folder;
}

/** A table of one run named `name` on the commit `source` holds now. */
export function tableOf(name, source, fields = {}) {
  return { [name]: { name, folder: fields.folder ?? runFolder(name), repository: `example/${name}`, commit: git(['rev-parse', 'HEAD'], source), variable: 'CREATOR_FIXTURE_SOURCE', start: START.noTeam, state: 'a fixture', forbidden: [], ...fields } };
}

export const liveRoot = () => join(tempFolder('attempt-live-'), 'live');

export const fakeHome = () => tempFolder('attempt-home-');

/** The stand-in: a go to the summary, an answer citing F01 to anything else. */
export const owner = ({ message }) => (message.includes('Shall I build it?') ? { reply: 'Go. [F01]', go: true, cost: 0 } : { reply: '1. A small tool. [F01]', go: false, cost: 0 });

/** The creator: a question, the summary, then the real build and propose with `spec`, the owner's kit sent to the pinned stand-in; it writes a CLI transcript under `home` and calls `seen` with the copy at its first turn. */
export function creatorOf({ home, spec = specOf('go-cli'), seen = () => {} }) {
  let sessions = 0;
  return ({ repo, env }) => {
    sessions += 1;
    const id = `00000000-0000-4000-8000-00000000000${sessions}`;
    let turn = 0;
    return {
      id,
      turn() {
        turn += 1;
        if (turn === 1) {
          seen(repo);
          mkdirSync(transcriptFolder(repo, home), { recursive: true });
          writeFileSync(join(transcriptFolder(repo, home), `${id}.jsonl`), `${JSON.stringify({ type: 'user', message: { content: [] } })}\n`);
          return { text: '1. What is the project for?', cost: 0 };
        }
        if (turn === 2) return { text: SUMMARY, cost: 0 };
        const file = join(TEMP, `spec-${sessions}.json`);
        writeFileSync(file, JSON.stringify(spec));
        const offline = pinnedKitEnvironment(env);
        const built = spawnSync(process.execPath, [BUILD, '--spec', file, '--target', repo], { cwd: repo, env: offline, encoding: 'utf8' });
        const proposed = spawnSync(process.execPath, [PROPOSE, '--target', repo], { cwd: repo, env: offline, encoding: 'utf8' });
        return { text: `${built.stdout}${built.stderr}${proposed.stdout}${proposed.stderr}`, cost: 0 };
      },
    };
  };
}

export const noProbe = () => [];

export const runCli = (args, env = process.env) => spawnSync(process.execPath, [ATTEMPT, ...args], { cwd: CLONE, env, encoding: 'utf8' });
