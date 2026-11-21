// The lines of the roles: the authors by folder, the review route, the agents every team has, the testers with the device, and the decision files.

import { areMissing, close, isUnder, listed, missing, same, sameSet, spoken, without, wrong } from '../verdict.mjs';

const CONFIG = 'autopilot.config.json';

export const teamRoles = (team) => Object.entries(team.config.roles ?? {}).map(([name, role]) => ({ name, folders: role.folders ?? [], review: role.review ?? 'reviewer' }));

const holder = (roles, folder) => roles.find((role) => role.folders.includes(folder)) ?? roles.find((role) => role.folders.some((outer) => isUnder(folder, outer)));

/** Each reference author with the team role that writes its first folder, or null. */
export function roleMap(reference, team) {
  const roles = teamRoles(team);
  return Object.entries(reference.roles.authors).map(([name, { folders, review }]) => ({ name, folders, review, team: folders.map((folder) => holder(roles, folder)).find(Boolean) ?? null }));
}

const rolesText = (roles) => listed(roles.map((role) => `${role.name} [${role.folders.join(', ')}]`));

function authors(reference, team) {
  const roles = teamRoles(team);
  const value = rolesText(roles);
  const map = roleMap(reference, team);
  const uncovered = map.flatMap(({ folders }) => folders.filter((folder) => !holder(roles, folder)));
  if (uncovered.length > 0) return missing(value, `no role writes ${spoken(uncovered)}`);
  const renamed = map.filter(({ name, team: role }) => role.name !== name).map(({ name, team: role }) => `named ${role.name}, not ${name}`);
  const regrouped = map.filter(({ folders, team: role }) => !sameSet(folders, role.folders)).map(({ name, team: role }) => `${name}'s folders are in ${role.name} [${role.folders.join(', ')}]`);
  const extra = roles.filter((role) => !map.some((entry) => entry.team?.name === role.name)).map((role) => `an extra role ${role.name}`);
  const notes = [...renamed, ...regrouped, ...extra];
  return regrouped.length + extra.length > 0 ? close(value, notes.join('; ')) : same(value, notes.join('; '));
}

function review(reference, team) {
  const map = roleMap(reference, team).filter((entry) => entry.team);
  const value = listed(map.map(({ team: role }) => `${role.name} by ${role.review}`));
  if (map.length === 0) return missing(value, 'no author of the reference is in the team');
  const weaker = map.filter(({ review: wanted, team: role }) => wanted === 'reviewer' && role.review !== 'reviewer');
  if (weaker.length > 0) return wrong(value, weaker.map(({ team: role }) => `${role.name} is reviewed by the ${role.review}, not the reviewer`).join('; '));
  const stricter = map.filter(({ review: wanted, team: role }) => wanted !== role.review);
  if (stricter.length > 0) return close(value, stricter.map(({ team: role }) => `${role.name} gets the reviewer where the reference has the lead`).join('; '));
  return same(value);
}

function everyTeam(reference, team) {
  const absent = without(reference.roles.every, Object.keys(team.agents));
  const value = listed(reference.roles.every.filter((name) => team.agents[name]));
  return absent.length > 0 ? missing(value, areMissing(absent)) : same(value);
}

export const testerGroups = (team) => Object.entries(team.config.testers ?? {}).map(([group, { agent }]) => ({ group, agent })).filter(({ agent }) => team.agents[agent]);

function testers(reference, team) {
  const found = testerGroups(team);
  const device = team.config.deviceCheck ?? { kind: 'none' };
  const value = `${listed(found.map(({ agent, group }) => `${agent} (${group})`))}; deviceCheck ${device.kind}${device.serial ? ` ${device.serial}` : ''}`;
  const wanted = Object.entries(reference.roles.testers);
  const wantedDevice = reference.roles.deviceCheck;
  if (wanted.length === 0 && wantedDevice.kind === 'none') {
    const added = [...found.map(({ agent }) => agent), ...(device.kind === 'none' ? [] : [`the ${device.kind}`])];
    return added.length === 0 ? same(value) : close(value, `adds ${spoken(added)}`);
  }
  const absent = wanted.filter(([, group]) => !found.some((tester) => tester.group === group)).map(([name]) => name);
  if (wantedDevice.kind !== 'none' && device.kind !== wantedDevice.kind) absent.push(`the ${wantedDevice.kind}`);
  const renamed = wanted.map(([name, group]) => [name, found.find((tester) => tester.group === group)]).filter(([name, tester]) => tester && tester.agent !== name).map(([name, tester]) => `named ${tester.agent}, not ${name}`);
  if (absent.length === wanted.length + (wantedDevice.kind === 'none' ? 0 : 1)) return missing(value, areMissing(absent));
  if (absent.length > 0) return close(value, areMissing(absent));
  if (wantedDevice.serial && device.serial !== wantedDevice.serial) return close(value, `the device is ${device.serial}, not ${wantedDevice.serial}`);
  return same(value, renamed.join('; '));
}

function decisionFiles(reference, team) {
  const files = team.config.decisionFiles ?? [];
  const wanted = reference.roles.decisionFiles;
  const absent = without(wanted, files);
  const extra = without(files, wanted);
  if (absent.length === 0 && extra.length === 0) return same(listed(files));
  if (absent.length === 0) return close(listed(files), `adds ${spoken(extra)}`);
  if (files.length >= wanted.length) return close(listed(files), `${spoken(extra)} in place of ${spoken(absent)}`);
  return missing(listed(files), areMissing(absent));
}

export const ROLE_LINES = [
  { id: 'L01', line: 'Author roles by folder', category: 'roles', evidence: `${CONFIG} roles`, judge: authors },
  { id: 'L02', line: 'Review route', category: 'roles', evidence: `${CONFIG} roles.*.review`, judge: review },
  { id: 'L03', line: 'Every-team agents', category: 'roles', evidence: '.claude/agents/', judge: everyTeam },
  { id: 'L04', line: 'Testers and device', category: 'roles', evidence: `${CONFIG} testers, deviceCheck`, judge: testers },
  { id: 'L05', line: 'Decision files', category: 'roles', evidence: `${CONFIG} decisionFiles`, judge: decisionFiles },
];
