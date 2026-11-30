// Loaded by NODE_OPTIONS into the build of a fault case: the git call CREATOR_GIT_FAULT names answers exit 128, and every other call goes to the real git.
//   trace logs each call to the file CREATOR_GIT_TRACE; call fails occurrence CREATOR_GIT_FAULT_AT of the call whose key is CREATOR_GIT_FAULT_CALL.

import childProcess from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { syncBuiltinESMExports } from 'node:module';
import { callKey, cloneOf, placeOf } from './git-calls.mjs';

const FAULT_LINE = 'fatal: the test failed this git call';

const original = childProcess.spawnSync;
const fault = process.env.CREATOR_GIT_FAULT;
const onBuild = process.argv[1]?.replace(/\\/g, '/').endsWith('build/build.mjs');
const clone = onBuild ? cloneOf(process.argv[1]) : null;
let statusSeen = false;
let seen = 0;

const textOf = (value) => (value === undefined || value === null ? '' : String(value));

const gitignoreOf = (cwd) => {
  try {
    return readFileSync(join(cwd ?? '.', '.gitignore'), 'utf8');
  } catch {
    return '';
  }
};

const faults = {
  state: (args, options) => [...args, textOf(options?.input)].some((part) => part.includes('.autopilot/lock.json')),
  status: (args) => {
    if (args[0] !== 'status' || statusSeen) return false;
    statusSeen = true;
    return true;
  },
  claude: (args, options) => args[0] === 'check-ignore' && textOf(options?.input).split('\0').some((path) => path.startsWith('.claude/')) && gitignoreOf(options?.cwd).split(/\r?\n/).includes('!.claude/agents/'),
  head: (args, options) => args.length === 2 && args[0] === 'rev-parse' && args[1] === 'HEAD' && placeOf(options?.cwd, clone) === 'project',
  trace: (args, options) => {
    appendFileSync(process.env.CREATOR_GIT_TRACE, `${JSON.stringify({ args, place: placeOf(options?.cwd, clone) })}\n`);
    return false;
  },
  call: (args, options) => {
    if (callKey(placeOf(options?.cwd, clone), args) !== process.env.CREATOR_GIT_FAULT_CALL) return false;
    seen += 1;
    return seen === Number(process.env.CREATOR_GIT_FAULT_AT);
  },
};

function failed(options) {
  const text = (value) => (options?.encoding ? value : Buffer.from(value));
  return { pid: 0, output: [null, text(''), text(`${FAULT_LINE}\n`)], stdout: text(''), stderr: text(`${FAULT_LINE}\n`), status: 128, signal: null };
}

if (onBuild && faults[fault]) {
  childProcess.spawnSync = function spawnSync(command, args, options) {
    return command === 'git' && Array.isArray(args) && faults[fault](args, options) ? failed(options) : original.call(this, command, args, options);
  };
  syncBuiltinESMExports();
}
