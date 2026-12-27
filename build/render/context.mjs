// The values the templates read, worked out once from a valid team spec and its configuration.

import { regressionBullet } from '../spec/regression.mjs';
import { tasksAtOnce } from '../spec/settings.mjs';

const quoted = (arg) => (/^[\w./:=@,+-]+$/.test(arg) ? arg : `"${arg}"`);
export const commandLine = (run) => run.map(quoted).join(' ');

export const spoken = (items, last = 'and') => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${last} ${items[items.length - 1]}`);
export const codes = (items) => items.map((item) => `\`${item}\``);

/** `text` in a code span that holds it whole and on one line. */
export function codeSpan(text) {
  const flat = text.replace(/\r\n|\n|\r/g, '\\n');
  const mark = '`'.repeat(Math.max(0, ...[...flat.matchAll(/`+/g)].map(([run]) => run.length)) + 1);
  return `${mark}${flat}${mark}`;
}

function decisionsRead(files, chosen, leaveOut) {
  const names = chosen ?? files.filter((name) => !leaveOut.includes(name));
  return spoken(codes(['common', ...names.filter((name) => name !== 'common')].map((name) => `${name}.md`)));
}

const atRoot = (folder) => folder === '.' || folder === '';
const step = ({ folder, run, name }) => ({ name, line: atRoot(folder) ?`\`${commandLine(run)}\`` : `from \`${folder}/\`: \`${commandLine(run)}\`` });

export const overlaps = (paths, folders) => paths.some((path) => folders.some((owned) => path.startsWith(owned) || owned.startsWith(path)));

function checksOf(folders, config) {
  const areas = config.checks.areas.filter((area) => overlaps(area.paths, folders));
  return [...areas.flatMap((area) => area.checks.map((check) => step({ ...check, folder: area.folder }))), ...config.checks.always.map((check) => step({ ...check, folder: '.' }))];
}

export const inside = (folder, folders) => folders.some((outer) => folder !== outer && folder.startsWith(outer));

function foldersLine(folders, others) {
  const carved = others.flatMap(({ name, folders: theirs }) => theirs.filter((folder) => inside(folder, folders)).map((folder) => `\`${folder}\` of \`${name}\``));
  return carved.length === 0 ? spoken(codes(folders)) : `${spoken(codes(folders))} outside ${spoken(carved)}`;
}

function member(member, files, leaveOut, config, others = []) {
  const folders = member.folders ?? [];
  return {
    ...member,
    foldersLine: foldersLine(folders, others),
    toolsLine: member.tools.join(', '),
    decisionsLine: decisionsRead(files, member.decisions, leaveOut),
    checks: checksOf(folders, config),
    dependencies: config.dependencies.filter((item) => overlaps(item.files, folders)).map((item) => ({ files: spoken(codes(item.files), 'or'), ...step(item) })),
  };
}

const exempted = ({ path, name, exact }) => (path ? `\`${path}\`${exact ? ' itself, not what is under it' : ''}` : `files named \`${name}\``);
const exemption = ({ rules, reason, ...item }) => ({ what: exempted(item), rules: rules.join(', '), reason });

export function contextOf(spec, config, kit) {
  const files = spec.decisionFiles;
  const roles = spec.roles.map((role) => member(role, files, ['lead', 'qa'], config, spec.roles.filter((other) => other !== role)));
  const bot = spec.owner.channel === 'bot' && kit.has.ownerQuestions;
  const inTeam = kit.has.testers ? spec.testers : [];
  const testers = inTeam.map((tester) => ({ ...member(tester, files, ['lead'], config), drives: tester.group === 'mobile', url: tester.group === 'browser' ? spec.deviceCheck.url : null }));
  const levels = [...new Set(inTeam.map((tester) => tester.level))];
  const areaChecks = config.checks.areas.map((area) => ({
    paths: spoken(codes(area.paths), 'or'),
    where: atRoot(area.folder) ? 'from the repository root' : `from \`${area.folder}/\``,
    commands: spoken(codes(area.checks.map((check) => commandLine(check.run)))),
  }));
  const formCheck = commandLine(config.checks.form.run);
  const always = config.checks.always.map((check) => step({ ...check, folder: '.' }).line);
  return {
    kit,
    kitSource: spec.kit?.source ?? kit.source,
    project: { ...spec.project, repositoryName: spec.project.repository.split('/').at(-1) },
    owner: { ...spec.owner, bot, english: /^english$/i.test(spec.owner.language) },
    autopilotRuns: bot || !kit.own.ask,
    service: spec.service,
    secrets: codes(spec.secretVariables.map((name) => `$${name}`)),
    secretsLine: spoken(codes(spec.secretVariables)),
    secretFilesLine: spoken(spec.secretFiles.map(codeSpan)),
    roles,
    rolesLine: spoken(codes(roles.map(({ name }) => name))),
    authorsLine: spoken(codes(roles.map(({ name }) => name))),
    testers,
    testersLine: spoken(codes(testers.map(({ name }) => name))),
    levels,
    levelsLine: spoken(codes(levels)),
    groupsLine: spoken(codes(testers.map(({ group }) => group))),
    device: spec.deviceCheck.kind === 'emulator' ? spec.deviceCheck : null,
    securityPaths: spec.securityPaths.map(({ name }) => name),
    securityLine: spoken(spec.securityPaths.map(({ name }) => name)),
    rules: spec.rules,
    regression: regressionBullet(spec.regression),
    notTaken: spec.notTaken,
    notesFile: kit.has.worktrees ? '.scratch/task-notes.md' : '.scratch/task-notes-<slug>.md',
    atOnce: tasksAtOnce(spec.settings, spec.kit, spec.ownValues),
    worktreesFolder: config.worktrees.folder,
    worktreeCopy: codes(config.worktrees.copy),
    worktreeCopyLine: spoken(codes(config.worktrees.copy)),
    formCheck,
    form: { ...config.form, strict: config.form.maxCodePoint <= 126 && config.form.maxFileLines <= 350 && config.form.maxFilesPerFolder <= 7 },
    everyPullRequest: [...(kit.own.form ? [`\`${formCheck}\``] : []), ...always].join(', '),
    areaChecks,
    exemptions: spec.form.exemptions.map(exemption),
    readers: {
      testDesigner: decisionsRead(files, null, ['lead']),
      reviewer: decisionsRead(files, null, ['lead', 'qa']),
      fixer: decisionsRead(files, ['common'], []),
    },
    decisionFiles: spoken(codes(files.map((name) => `${name}.md`))),
  };
}
