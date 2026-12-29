// Runs the script of the next question on a file of answers in a folder of its own, with neither git nor gh in its reach, and the inputs its tests start from.

import { tempFolder } from '../../support.mjs';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLONE } from '../../support.mjs';
import { QUESTIONS } from '../../../build/interview/questions.mjs';

const NEXT = join(CLONE, 'build', 'interview', 'next.mjs');

/** The script's run with `args`, no program on its PATH, as its status, its answer when it printed one and its error text. */
export function runNext(args) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [NEXT, ...args], { env: { ...process.env, PATH: '', Path: '' }, encoding: 'utf8' });
  return { status, stdout, stderr, answer: stdout === '' ? null : JSON.parse(stdout) };
}

/** The script's run on a file that holds `input`, a text as it is and anything else as JSON. */
export function runOn(input) {
  const file = join(tempFolder('interview-'), 'answers.json');
  writeFileSync(file, typeof input === 'string' ? input : JSON.stringify(input));
  return runNext(['--answers', file]);
}

/** The answer of the script on `input`, which it takes. */
export function answerOn(input) {
  const { status, stdout, answer } = runOn(input);
  if (status !== 0) throw new Error(`exit ${status}: ${stdout}`);
  return answer;
}

export const NO_SETTINGS = { ok: true, settings: [], lacks: ['tasks.atOnce', 'liftedBans', 'checks.runOn', 'checks.localLimitMinutes'], clouds: [] };
export const FIRST_BUILD = { mode: 'build', kitLock: null, kits: [], kitVersion: { recorded: null, installed: null } };

const cloud = (name) => ({ name, steps: 'Open an account.' });

/** What the list of the settings answers on a kit that has them all, with `count` clouds. */
export const allSettings = (count = 1) => ({ ok: true, settings: NO_SETTINGS.lacks, lacks: [], clouds: ['One', 'Two'].slice(0, count).map(cloud) });

export const JUDGED_KEYS = QUESTIONS.filter(({ condition }) => condition.judge !== undefined).map(({ key }) => key);

const noneOf = (keys) => Object.fromEntries(keys.map((key) => [key, false]));

/** A first build for a Client with no UI and nothing answered, no judged condition holding, on a kit with no setting. */
export const START = { level: 'Client', answers: {}, found: { ui: false }, judged: noneOf(JUDGED_KEYS), settings: NO_SETTINGS, read: FIRST_BUILD };

/** The questions a Client is asked on a first build of a project with no UI, on a kit with no setting, in the order of asking. */
export const CLIENT_FIRST_BUILD = [
  'language',
  ...['purpose', 'existing', 'firstThing', 'notYet', 'worst', 'audience', 'appLanguages', 'accessibility'],
  ...['platforms', 'offline', 'devices', 'storedData', 'privateData', 'accounts', 'ownerSteps', 'worktreeInputs', 'secretFiles', 'look', 'drawings'],
  ...['ownDecisions', 'withoutAsking', 'neverTouch', 'merges', 'reportLanguage', 'channel', 'news', 'whenAway', 'quietHours', 'account', 'budget', 'dates', 'computerLimits'],
  ...['proof', 'harmfulParts', 'regression', 'checksRun', 'testFolders', 'formRules'],
];

/** The questions only the owner's own answer settles, in the order of asking. */
export const CONFIRMED = [
  ...['kitFolder', 'kitOfLock', 'kitOfUnreadLock', 'kitWithoutQuestions', 'kitWithoutBoard', 'newerKit'],
  ...['worktreeInputs', 'secretFiles', 'liftedBans', 'reportLanguage', 'existingBoard'],
  ...['privacyLevel', 'providerPrivacy', 'modelBudget'],
  ...['cloudReady', 'spendingLimit', 'keptHere', 'harmfulParts', 'checksRun', 'testFolders', 'formRules', 'workflows'],
  ...['playback', 'go'],
];

const CLOSED = { ui: true, scenarios: ['A member proposes a book', 'A member votes', 'A member reads the result'], liftedBans: [], channel: 'bot', atOnce: 3, runOn: 'local', localLimit: 5, go: true, kitOfLock: 'default', kitWithoutQuestions: 'keep', kitWithoutBoard: 'keep', kitFolder: true, newerKit: true, workflows: true };

/** An answer each of `keys` takes. */
export const answersFor = (keys) => Object.fromEntries(keys.map((key) => [key, CLOSED[key] ?? 'An answer of the owner.']));
