// Reads a team spec and refuses one that does not fit, naming the field and never a value.

import { KNOWN_TARGETS, PRIVACY_LEVELS } from '../render/targets/known.mjs';
import { NAME, list, object, oneOf, refuse, text, texts, variable } from './fields.mjs';
import { refuseForeignAreaPaths } from './refuse/areas.mjs';
import { refuseForeignDevices } from './refuse/devices.mjs';
import { firstTasks } from './first-tasks.mjs';
import { HEAVY_RUN_FIELDS, cloudOf } from './heavy-runs.mjs';
import { BY_KIT, refuseMisfit } from './kit/fit.mjs';
import { isDescribed, specKit } from './kit/kit.mjs';
import { targetFields } from './project/targets.mjs';
import { uxOf } from './project/ux.mjs';
import { regression } from './regression.mjs';
import { refuseSecrets } from './refuse/secrets.mjs';
import { refuseTaskReferences } from './refuse/task-references.mjs';
import { otherSettingsOf } from './kit/other-settings.mjs';
import { SETTING_FIELDS, chosenSettings } from './settings.mjs';
import { roles, testers } from './team.mjs';

export const TOP = ['spec', 'project', 'owner', 'service', 'secretVariables', 'secretFiles', 'roles', 'testers', 'deviceCheck', 'checks', 'dependencies', 'testCases', 'worktrees', 'qa', 'securityPaths', 'rules', 'decisionFiles', 'decisions', 'notTaken', 'firstTasks', 'regression', 'form', 'readme', 'kit', 'otherSettings', 'ui', 'ux', 'targets', 'privacy', 'providerPrivacy', 'budget', ...HEAVY_RUN_FIELDS, ...SETTING_FIELDS];
export const REQUIRED = ['project', 'owner', 'service', 'roles', 'deviceCheck', 'testCases', 'worktrees', 'securityPaths'];
const REPOSITORY = /^[\w.-]+\/[\w.-]+$/;
const ACCOUNT = /^[\w.-]+$/;
const LEAD_FILES = ['common', 'lead'];
const DEVICE_KINDS = ['none', 'emulator', 'browser'];
const WEB_ADDRESS = /^https?:\/\/\S+$/;
const OWN_VOICE = /\b(?:I|[Mm]e|[Mm]y|[Mm]yself|[Mm]ine)\b/;

function merges(value) {
  const sentence = text(value, 'owner.merges');
  if (OWN_VOICE.test(sentence)) refuse('owner.merges', 'is said in the owner\'s own voice, which the team\'s files would read as the agent\'s: say it about the owner, as "The owner merges, squash only"');
  return sentence;
}

function project(value) {
  object(value, 'project', ['name', 'repository', 'summary', 'board'], ['name', 'repository', 'summary', 'board']);
  const board = object(value.board, 'project.board', ['owner', 'number'], ['owner']);
  if (board.number !== undefined && (!Number.isInteger(board.number) || board.number < 1)) refuse('project.board.number', 'must be a whole number above 0');
  return {
    name: text(value.name, 'project.name'),
    repository: text(value.repository, 'project.repository', REPOSITORY, 'must be owner/name'),
    summary: text(value.summary, 'project.summary'),
    board: { owner: text(board.owner, 'project.board.owner', ACCOUNT, 'must be a GitHub account name'), ...(board.number === undefined ? {} : { number: board.number }) },
  };
}

function owner(value) {
  object(value, 'owner', ['language', 'level', 'channel', 'merges'], ['language', 'level', 'channel', 'merges']);
  return {
    language: text(value.language, 'owner.language'),
    level: oneOf(value.level, 'owner.level', ['Client', 'Developer']),
    channel: oneOf(value.channel, 'owner.channel', ['bot', 'chat']),
    merges: merges(value.merges),
  };
}

function deviceCheck(value) {
  object(value, 'deviceCheck', ['kind', 'serial', 'url'], ['kind']);
  const kind = oneOf(value.kind, 'deviceCheck.kind', DEVICE_KINDS);
  if (kind !== 'browser' && value.url !== undefined) refuse('deviceCheck.url', 'is only for the browser');
  if (kind !== 'emulator' && value.serial !== undefined) refuse('deviceCheck.serial', 'is only for the emulator');
  if (kind === 'none') return { kind };
  if (kind === 'browser') return { kind, url: text(value.url, 'deviceCheck.url', WEB_ADDRESS, 'must be an http or https address') };
  return { kind, serial: text(value.serial, 'deviceCheck.serial') };
}

function decisionFiles(value = LEAD_FILES) {
  const names = list(value, 'decisionFiles', (item, at) => text(item, at, NAME, 'is not a lowercase name'));
  if (LEAD_FILES.some((name) => !names.includes(name))) refuse('decisionFiles', 'must hold common and lead');
  return [...new Set(names)];
}

function decisions(value = {}, files) {
  object(value, 'decisions', files);
  return Object.fromEntries(Object.entries(value).map(([file, entries]) => {
    const read = texts(entries, `decisions.${file}`);
    if (read.length > 40 || read.reduce((bytes, entry) => bytes + Buffer.byteLength(`- ${entry}\n`), 0) > 4096) refuse(`decisions.${file}`, 'holds more than a decisions file takes: 40 entries and 4096 bytes');
    return [file, read];
  }));
}

const section = (value, field) => {
  object(value, field, ['title', 'bullets'], ['title', 'bullets']);
  return { title: text(value.title, `${field}.title`), bullets: list(value.bullets, `${field}.bullets`, (item, at) => text(item, at)) };
};

/** A security path: a phrase, or a name with the paths it covers, which the kit's start reads. */
const securityPath = (value, field) => {
  if (typeof value === 'string') return { name: text(value, field), paths: [] };
  object(value, field, ['name', 'paths', 'privacy'], ['name', 'paths']);
  const privacy = value.privacy === undefined ? {} : { privacy: oneOf(value.privacy, `${field}.privacy`, PRIVACY_LEVELS) };
  return { name: text(value.name, `${field}.name`), paths: list(value.paths, `${field}.paths`, (item, at) => text(item, at)), ...privacy };
};

/** The form limits a spec may set, each with the kit's strict value and its range. */
const FORM_LIMITS = { maxCodePoint: [126, 126, 0x10ffff], maxFileLines: [350, 1, Infinity], maxFilesPerFolder: [7, 1, Infinity] };

function formLimits(form) {
  return Object.fromEntries(Object.entries(FORM_LIMITS).map(([name, [strict, low, high]]) => {
    const value = form[name] ?? strict;
    if (!Number.isInteger(value) || value < low || value > high) refuse(`form.${name}`, `must be a whole number from ${low}${high === Infinity ? ' up' : ` to ${high}`}`);
    return [name, value];
  }));
}

const choice = (value, field) => {
  object(value, field, ['choice', 'reason'], ['choice', 'reason']);
  return { choice: text(value.choice, `${field}.choice`), reason: text(value.reason, `${field}.reason`).trim().replace(/\.$/, '') };
};

/** The team spec as read, refused unless it fits; `targets` adds build targets to the known ones, which only code can hand it. */
export function validSpec(raw, { targets = {} } = {}) {
  refuseSecrets(raw);
  refuseTaskReferences(raw);
  const described = isDescribed(raw?.kit) ? specKit(raw.kit) : null;
  object(raw, '', TOP, described === null ? REQUIRED : REQUIRED.filter((field) => !BY_KIT.includes(field)));
  if (raw.spec !== undefined && raw.spec !== 1) refuse('spec', 'must be 1');
  const files = decisionFiles(raw.decisionFiles);
  const device = deviceCheck(raw.deviceCheck);
  refuseForeignDevices(raw, device);
  const service = raw.service === undefined ? null : object(raw.service, 'service', ['urlVariable', 'tokenVariable'], ['urlVariable', 'tokenVariable']);
  const form = object(raw.form ?? {}, 'form', ['exemptions', 'owners', ...Object.keys(FORM_LIMITS)]);
  const team = roles(raw.roles, files);
  refuseForeignAreaPaths(raw.checks, team);
  const spec = {
    project: project(raw.project),
    owner: owner(raw.owner),
    service: service === null ? null : { urlVariable: variable(service.urlVariable, 'service.urlVariable'), tokenVariable: variable(service.tokenVariable, 'service.tokenVariable') },
    secretVariables: list(raw.secretVariables ?? [], 'secretVariables', variable, { empty: true }),
    secretFiles: list(raw.secretFiles ?? [], 'secretFiles', (item, at) => text(item, at), { empty: true }),
    roles: team,
    testers: testers(raw.testers, device, files),
    deviceCheck: device,
    checks: object(raw.checks ?? {}, 'checks', ['always', 'areas', 'runOn', 'localLimitMinutes']),
    dependencies: raw.dependencies ?? [],
    testCases: raw.testCases,
    worktrees: raw.worktrees,
    qa: raw.qa,
    securityPaths: list(raw.securityPaths, 'securityPaths', securityPath),
    rules: list(raw.rules ?? [], 'rules', section, { empty: true }),
    decisionFiles: files,
    decisions: decisions(raw.decisions, files),
    notTaken: list(raw.notTaken ?? [], 'notTaken', choice, { empty: true }),
    firstTasks: firstTasks(raw.firstTasks),
    ...(raw.regression === undefined ? {} : { regression: regression(raw.regression) }),
    ...uxOf(raw, team),
    cloud: cloudOf(raw),
    settings: chosenSettings(raw),
    otherSettings: otherSettingsOf(raw.otherSettings),
    form: { ...formLimits(form), exemptions: form.exemptions ?? [], owners: form.owners ?? [] },
    readme: raw.readme === undefined ? null : text(raw.readme, 'readme'),
    kit: described ?? specKit(raw.kit),
  };
  Object.assign(spec, targetFields(raw, spec, { ...KNOWN_TARGETS, ...targets }));
  if (described !== null) refuseMisfit(described.profile, raw.kit.profile, spec);
  return spec;
}
