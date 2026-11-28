// The recorded photo-duplicates-manager spec, read in memory and given a browser tester; the recorded run is never written.

import { CLONE } from '../support.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const BROWSER_URL = 'http://localhost:5173';
export const BROWSER_CHECK = { kind: 'browser', url: BROWSER_URL };
export const QA_STEP = { name: 'npm ci', folder: 'front-end', run: ['npm', 'ci'], missing: 'front-end/node_modules' };

export const QA_BROWSER = {
  group: 'browser',
  level: 'device-web',
  title: 'Browser tester',
  description: 'Checks every change to the server build in a browser: the real page in English and Russian.',
  duties: 'open the server build of the change in a browser, check each case on the real page, report with screenshots',
  reason: 'the owner checks the server build of the app in a browser beside the desktop app',
  tools: ['Read', 'Grep', 'Glob', 'Bash'],
};

/** The pdm spec as recorded in `runs/pdm-own-claude/spec.json`. */
export const pdmSpec = () => JSON.parse(readFileSync(join(CLONE, 'runs', 'pdm-own-claude', 'spec.json'), 'utf8'));

/** The pdm spec with the browser device check, its one QA step and `testers` built from the recorded desktop tester and `QA_BROWSER`. */
export function browserSpec({ desktop = true, browser = {}, deviceCheck = BROWSER_CHECK } = {}) {
  const spec = pdmSpec();
  const testers = { ...(desktop ? { 'qa-desktop': spec.testers['qa-desktop'] } : {}), 'qa-browser': { ...QA_BROWSER, ...browser } };
  return { ...spec, deviceCheck, qa: { browser: [QA_STEP] }, testers };
}
