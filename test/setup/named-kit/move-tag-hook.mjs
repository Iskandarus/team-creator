// Loaded by NODE_OPTIONS into the setup of a moved-tag case: right after fetch number MOVE_TAG_AT (1 by default) of refs/tags/MOVE_TAG_NAME returns, the tag moves to MOVE_TAG_TO in the bare MOVE_TAG_BARE, or with MOVE_TAG_IN=fetcher in the repository that fetched, which first takes refs/heads/moved from that bare.

import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';

const original = childProcess.spawnSync;
const onSetup = process.argv[1]?.replace(/\\/g, '/').endsWith('setup/setup.mjs');
const { MOVE_TAG_BARE: bare, MOVE_TAG_NAME: tag, MOVE_TAG_TO: to, MOVE_TAG_IN: where } = process.env;
const at = Number(process.env.MOVE_TAG_AT ?? 1);
let fetches = 0;

const fetchesTag = (command, args) => command === 'git' && Array.isArray(args) && args[0] === 'fetch' && args.some((arg) => String(arg).includes(`refs/tags/${tag}`));

function moveTag(fetcher) {
  if (where !== 'fetcher') {
    original('git', ['tag', '-f', tag, to], { cwd: bare, windowsHide: true });
    return;
  }
  original('git', ['fetch', '-q', '--no-tags', bare, '+refs/heads/moved:refs/heads/moved'], { cwd: fetcher, windowsHide: true });
  original('git', ['tag', '-f', tag, to], { cwd: fetcher, windowsHide: true });
}

if (onSetup && bare && tag && to) {
  childProcess.spawnSync = function spawnSync(command, args, options) {
    const result = original.call(this, command, args, options);
    if (fetchesTag(command, args) && (fetches += 1) === at) moveTag(options?.cwd);
    return result;
  };
  syncBuiltinESMExports();
}
