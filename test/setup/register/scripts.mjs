// A machine that cannot read the service repository, the git commands a step runs on it, and the creator's copy of the add-project scripts.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pinned } from '../../../scripts/kit/fetch.mjs';
import { CLONE, git, tempFolder } from '../../support.mjs';

const SERVICE_URL = pinned().addProject.source;
const KIT_FOLDER = join(CLONE, '.kit');

/** The git variables under which the service URL means a folder that holds no repository. */
export function noServiceGit() {
  const config = join(tempFolder('gitconfig-'), 'gitconfig');
  const target = join(tempFolder('no-service-'), 'no-such-service');
  git(['config', '--file', config, `url.${target.replaceAll('\\', '/')}.insteadOf`, SERVICE_URL], tempFolder('git-cwd-'));
  return { GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_GLOBAL: config };
}

/** The no-service git variables with `GIT_TRACE` set, and the file the trace goes to. */
export function withoutService() {
  const trace = join(tempFolder('git-trace-'), 'git-trace.log');
  return { trace, variables: { ...noServiceGit(), GIT_TRACE: trace } };
}

/** Each git command of the trace, as git wrote it after its label. */
export function tracedCommands(trace) {
  if (!existsSync(trace)) return [];
  return readFileSync(trace, 'utf8').split(/\r?\n/).filter((line) => / trace: [\w-]+: /.test(line)).map((line) => line.replace(/^.*? trace: [\w-]+: /, ''));
}

/** The bytes of the stamp of the creator's `.kit/` and the listing of its add-project scripts, each null when absent. */
export function kitSnapshot() {
  const stamp = join(KIT_FOLDER, '.fetched-tag');
  const scripts = join(KIT_FOLDER, 'scripts', 'add-project');
  return { stamp: existsSync(stamp) ? readFileSync(stamp) : null, scripts: existsSync(scripts) ? readdirSync(scripts, { recursive: true }).sort() : null };
}
