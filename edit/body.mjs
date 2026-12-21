// The description of the pull request that proposes an edit of the team: what the creator changed, and every file of the project's it kept, with what it would have changed there.

import { CONFIG_FILE } from '../.kit/kit/scripts/autopilot/config/load.mjs';
import { heavyRunsSection, kitSection, leftOutSection, roleLines, section, settingsSection } from '../build/render/body.mjs';
import { checkedBefore, formLine, proposedKit } from '../build/render/kit/proposal.mjs';
import { shippedProfile } from '../setup/kit-check/profile/shipped.mjs';
import { TEAM_RECORD } from './record.mjs';

const code = (text) => `\`${text}\``;
const CARRY_OVER = 'What the creator would change in a file the project kept is listed above; the owner carries over by hand what they want of it, in a change of their own.';
const NOTHING_CHANGED = 'The creator changes no file of the team on main, so there is nothing to propose. What it left out:';
const fenceFor = (text) => '`'.repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map(([run]) => run.length + 1)));

function droppedLines(build) {
  return (build.droppedRoles ?? []).map(({ name, path }) => {
    if ((build.deleted ?? []).includes(path)) return `- ${code(name)}: the new spec no longer has it, so its agent ${code(path)} is removed.`;
    if ((build.kept ?? []).includes(path)) return `- ${code(name)}: the new spec no longer has it; its agent ${code(path)} is kept, since the project edited it.`;
    return `- ${code(name)}: the new spec no longer has it, and its agent was gone already.`;
  });
}

function deletedLines({ deleted = [], droppedRoles = [] }) {
  const explained = droppedRoles.map(({ path }) => path);
  return deleted.filter((path) => !explained.includes(path)).map((path) => `- ${code(path)}: removed, since the creator wrote it and the new spec gives the team no such file.`);
}

function fieldLines(fields) {
  if (fields === null) return [' It is not valid JSON, so no field is named; the creator\'s version is below.'];
  if (fields.length === 0) return [' The creator would set no field.'];
  return [' The fields the creator would set:', ...fields.map(({ path, value, removed }) => `  - ${code(path)}: ${removed ? 'removed' : code(JSON.stringify(value))}`)];
}

function editedLine(item) {
  const head = `- ${code(item.path)} (${item.reason})`;
  if (item.dropped) return [`${head}: the new spec no longer has it; the creator would remove it.`];
  const against = item.against === 'project' ? " They are measured against the project's file, as the creator could not rebuild its earlier version." : '';
  if (item.fields !== undefined) {
    const [first, ...rest] = fieldLines(item.fields);
    return [`${head}: kept whole.${first}${item.fields?.length > 0 ? against : ''}`, ...rest];
  }
  if (item.against === undefined) return [`${head}.`];
  const sentences = item.sentences ?? [];
  if (item.diff === null) return [`${head}. The creator's new version changes nothing in it.`];
  return [`${head}.${sentences.length > 0 ? ` ${sentences.join(' ')}${against}` : ''}`];
}

const SUMMARY = {
  creator: (path) => `What the creator changes in <code>${path}</code> since it wrote it`,
  project: (path) => `The creator's version of <code>${path}</code> against the project's`,
};

function diffBlocks(edited) {
  const blocks = edited.filter(({ diff }) => typeof diff === 'string').flatMap(({ path, diff, against }) => {
    const fence = fenceFor(diff);
    return [`<details><summary>${SUMMARY[against](path)}</summary>`, '', `${fence}diff`, diff, fence, '', '</details>', ''];
  });
  return blocks.length === 0 ? [] : ['', 'What the creator would change in the files kept, for the owner to carry over by hand:', '', ...blocks.slice(0, -1)];
}

/** The sections on what the edit did not write: the files it kept, those the project removed and the state folders `.gitignore` does not name. */
function leftOutSections({ edited = [], removed = [], stateNotIgnored = [] }) {
  return [
    ...section('Files the project edited, kept as they are', [...edited.flatMap(editedLine), ...diffBlocks(edited)]),
    ...section('Files the project removed, not added again', removed.map((path) => `- ${code(path)}`)),
    ...section("State folders of the kit the project's `.gitignore` does not name", stateNotIgnored.map((folder) => `- ${code(folder)}: the kit keeps the state of its runs there, and an edit writes no \`.gitignore\`; the owner adds this line to it.`)),
  ];
}

const changesNothing = ({ path, dropped, against, fields, diff }) => !dropped && against !== undefined && (path === CONFIG_FILE ? fields?.length === 0 : diff === null);

/** What an edit with nothing to commit says it left out, or null when the team is what the creator would write. */
export function leftOutMessage(build) {
  const edited = (build.edited ?? []).filter((item) => !changesNothing(item));
  const sections = leftOutSections({ ...build, edited });
  if (sections.length === 0) return null;
  return [NOTHING_CHANGED, ...sections, ...(edited.length > 0 ? ['', CARRY_OVER] : [])].join('\n');
}

export function editBody({ spec, build, form, profile = shippedProfile() }) {
  const kit = proposedKit(profile);
  const name = spec?.project?.name ?? 'the project';
  const edited = build.edited ?? [];
  const lines = [
    '## What changed',
    '',
    `The autopilot creator's edit of the team of agents of ${name}, from the owner's new answers. The team files the project left as the creator wrote them are rewritten; the files the project edited or removed since then are kept as they are and listed below. The creator's record \`${TEAM_RECORD}\` holds the hash of every file it wrote. Nothing of the product is changed.`,
    ...(spec ? section('The roles', roleLines(spec, kit)) : []),
    ...kitSection(spec, kit, build, true),
    ...leftOutSection(spec),
    ...settingsSection(spec, build),
    ...heavyRunsSection(spec, build, profile),
    ...section('Roles the new spec drops', droppedLines(build)),
    ...section('Files of the team the new spec no longer has', deletedLines(build)),
    ...leftOutSections(build),
    '',
    '## Why',
    '',
    spec ? `${spec.project.summary} The owner answered the creator's questions again at the ${spec.owner.level} level, and the creator rebuilt the team from its record of what it wrote before.` : "The owner asked the creator to edit the team of agents.",
    '',
    '## How verified',
    '',
    `- The build compared every team file on \`main\` with its hash in \`${TEAM_RECORD}\`, where a checkout's line ends are not an edit, and ${checkedBefore(kit)} before it wrote a file.`,
    formLine(form, kit),
    '',
    '## Next',
    '',
    '- The owner reads the changes and merges this pull request, or sends it back with what to change.',
    ...(edited.length > 0 ? [`- ${CARRY_OVER}`] : []),
  ];
  return `${lines.join('\n')}\n`;
}
