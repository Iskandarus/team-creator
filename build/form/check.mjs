// The kit's form check over the files of a branch and its result in one line; a configuration that names no board yet is read by the check with the stand-in number, and one that holds settings only the kit's own description names or the tier of a role is read without them.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shippedProfile } from '../../setup/kit-check/profile/shipped.mjs';
import { BOARD_TO_COME, withBoard } from '../render/config.mjs';
import { kitOf } from '../render/kit/value.mjs';
import { withoutFields } from '../spec/kit/other-settings.mjs';
import { withoutTiers } from '../spec/kit/role-tiers.mjs';
import { errorLine, withoutMachinePaths } from './reason.mjs';

const FORM_CHECK = fileURLToPath(new URL('../../.kit/kit/scripts/check-repo-form.mjs', import.meta.url));
const BOARD_HOOK = new URL('./board-to-come.mjs', import.meta.url).href;
const CONFIG = 'autopilot.config.json';
const FINDINGS_SUFFIX = 'in files the project already had; the first task fixes them or names their exemptions';
const NO_CHECK = 'not checked: the kit has no form check';
const CHECK_TO_COME = "not checked: the kit's own check runs once it is installed";

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The configuration text without the dotted fields `leaveOut`, without the tiers of the roles when `tiers`, and with the stand-in board added before its closing brace; null when it names a board and none of them, or is no JSON object. */
export function standInText(text, leaveOut = [], { tiers = false } = {}) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(raw) || !(raw.project === undefined || isObject(raw.project))) return null;
  const kept = withoutFields(tiers ? withoutTiers(raw) : raw, leaveOut);
  const read = kept === raw ? text : `${JSON.stringify(kept, null, 2)}\n`;
  if (kept.project?.number !== undefined) return kept === raw ? null : read;
  const end = read.lastIndexOf('}');
  const project = `"project":${JSON.stringify(withBoard(kept, BOARD_TO_COME).project)}`;
  return `${read.slice(0, end)}${Object.keys(kept).length === 0 ? '' : ','}${project}${read.slice(end)}`;
}

function standInOf(root, leaveOut, tiers) {
  const file = join(root, CONFIG);
  return existsSync(file) ? standInText(readFileSync(file, 'utf8'), leaveOut, { tiers }) : null;
}

function runCheck(root, standIn) {
  if (standIn === null) return spawnSync(process.execPath, [FORM_CHECK], { cwd: root, encoding: 'utf8' });
  const folder = mkdtempSync(join(tmpdir(), 'creator-form-'));
  try {
    const file = join(folder, CONFIG);
    writeFileSync(file, standIn);
    const env = { ...process.env, CREATOR_FORM_TARGET: join(root, CONFIG), CREATOR_FORM_STAND_IN: file };
    return spawnSync(process.execPath, ['--import', BOARD_HOOK, FORM_CHECK], { cwd: root, env, encoding: 'utf8' });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

const linesOf = (text) => (text ?? '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

/** `clean`, the check's FAILED line with what it means for the team, or `it did not run: ` and the check's error line with no path of the machine; `not checked: ` and why for a `profile` whose kit has no form check or one of its own, which is never run; the fields `leaveOut` of the configuration, and the tiers of the roles on a kit that reads them, are not shown to the check. */
export function formCheck(root, profile = shippedProfile(), leaveOut = []) {
  const kit = kitOf(profile);
  if (!kit.own.form) return kit.lacks.formCheck ? NO_CHECK : CHECK_TO_COME;
  const result = runCheck(root, standInOf(root, leaveOut, kit.readsTier));
  if (result.status === 0) return 'clean';
  const findings = linesOf(result.stdout).find((line) => line.startsWith('FAILED'));
  if (findings !== undefined) return `${findings} ${FINDINGS_SUFFIX}`;
  const reason = errorLine(linesOf(result.stderr)) ?? result.error?.message ?? `the check stopped with exit code ${result.status} and printed no reason`;
  return `it did not run: ${withoutMachinePaths(reason, root)}`;
}
