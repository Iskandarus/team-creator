// The first roadmap: one issue per first task in the owner's order, each with its one type label, on the board in Todo, and with the bot channel, once the service knows the token as the project's own, a roadmap row at its position; for a kit that keeps its tasks elsewhere, the list the owner adds there.

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { STATUS, setStatus } from '../.kit/kit/scripts/autopilot/parallel/project.mjs';
import { ServiceError, connect, settingsFromEnvironment } from '../.kit/kit/scripts/autopilot/service/api.mjs';
import { addProjectLines } from '../build/render/add-project.mjs';
import { issueBody, taskTemplate } from './issue-body.mjs';
import { projectName } from './register/block.mjs';
import { checkRegistration } from './register/health.mjs';
import { REGISTER } from './register/register.mjs';
import { NO_ROADMAP, OWN_ROADMAP, taskListLines } from './install/steps.mjs';
import { SetupError, mustGh } from './state.mjs';

const LABELS = {
  enhancement: { color: 'a2eeef', description: 'New feature or request' },
  bug: { color: 'd73a4a', description: 'Something does not work' },
  documentation: { color: '0075ca', description: 'Improvements or additions to documentation' },
};
const LIST_LIMIT = '500';

function ensureLabels(root, tasks, say) {
  const have = new Set(JSON.parse(mustGh(['label', 'list', '--json', 'name', '--limit', LIST_LIMIT], root)).map(({ name }) => name));
  for (const type of new Set(tasks.map((task) => task.type))) {
    if (have.has(type)) continue;
    mustGh(['label', 'create', type, '--color', LABELS[type].color, '--description', LABELS[type].description], root);
    say(`Created the label ${type}.`);
  }
}

function adoptFiled(root, tasks, { state, save }) {
  const listed = JSON.parse(mustGh(['issue', 'list', '--state', 'all', '--limit', LIST_LIMIT, '--json', 'number,title,url'], root));
  for (const task of tasks) {
    const found = listed.find((issue) => issue.title === task.title);
    if (found) state.issues.push({ title: task.title, number: found.number, url: found.url, card: false, row: false });
  }
  save();
}

function fileIssue(root, task, body, index) {
  const folder = mkdtempSync(join(tmpdir(), 'creator-issue-'));
  try {
    const file = join(folder, 'body.md');
    writeFileSync(file, body);
    let url;
    try {
      url = mustGh(['issue', 'create', '--title', task.title, '--label', task.type, '--body-file', file], root).split('\n').pop().trim();
    } catch (error) {
      if (!(error instanceof SetupError)) throw error;
      throw new SetupError(`${error.message} (firstTasks[${index}]); the issues filed before it are kept, and a second run files the rest.`);
    }
    const number = Number(url.match(/\/issues\/(\d+)$/)?.[1]);
    if (!number) throw new SetupError(`gh issue create answered no issue address for firstTasks[${index}]`);
    return { title: task.title, number, url, card: false, row: false };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** Refuses unless the service answers `settings.token` as the project's own, and says the check's warnings when it does. */
async function checkOwnToken(root, spec, board, settings, say) {
  const name = projectName(spec);
  const { code, lines } = await checkRegistration({ name, board, settings });
  if (code !== 0) throw new SetupError(`${lines[0]} No roadmap row was added: once \`node ${REGISTER} --target ${root}\` answers registered: ${name}, run the setup again to add them.`);
  for (const line of lines.slice(1)) say(line);
}

async function addRows(root, spec, board, { tasks, recorded, save, say }) {
  const pending = tasks.map((task, index) => ({ issue: recorded(task), position: index + 1 })).filter(({ issue }) => !issue.row);
  if (pending.length === 0) return;
  const settings = settingsFromEnvironment();
  const service = connect(settings);
  if (!service.configured) {
    say(`The roadmap rows wait for the project's registration in the autopilot service: \`node ${REGISTER} --target ${root}\` hands the owner the block with the board's number and checks it; once ${service.unset.join(' and ')} ${service.unset.length > 1 ? 'are' : 'is'} set and it answers registered, run the setup again to add them.`);
    return;
  }
  await checkOwnToken(root, spec, board, settings, say);
  for (const { issue, position } of pending) {
    let answer;
    try {
      answer = await service.addRow({ issue: issue.number, title: issue.title, position });
    } catch (error) {
      if (!(error instanceof ServiceError)) throw error;
      throw new SetupError(`The roadmap row of issue ${issue.number} was not added: ${error.message}; a second run adds the rows still missing.`);
    }
    issue.row = true;
    save();
    say(answer === 'added' ? `Added the roadmap row of issue ${issue.number} at position ${position}.` : `The roadmap already holds a row for issue ${issue.number}.`);
  }
}

/** Files each first task the record does not hold yet as an issue and puts it on the default board in Todo, when the kit has that board; answers how to find the recorded issue of a task. */
function fileIssues({ root, spec, record, say, steps }) {
  const { state, save } = record;
  const tasks = spec.firstTasks;
  const recorded = (task) => state.issues.find((issue) => issue.title === task.title);
  if (tasks.some((task) => !recorded(task))) adoptFiled(root, tasks.filter((task) => !recorded(task)), record);
  const missing = tasks.filter((task) => !recorded(task));
  if (missing.length > 0) ensureLabels(root, missing, say);
  const template = taskTemplate(root);
  for (const [index, task] of tasks.entries()) {
    let issue = recorded(task);
    if (!issue) {
      issue = fileIssue(root, task, issueBody(template, task, { index, count: tasks.length }), index);
      state.issues.push(issue);
      save();
      say(`Filed issue ${issue.number}: ${task.title} (${task.type}).`);
    }
    if (!issue.card && steps.board === 'default') {
      setStatus(root, { number: issue.number, url: issue.url }, STATUS.todo);
      issue.card = true;
      save();
      say(`Issue ${issue.number} is on the board in ${STATUS.todo}.`);
    }
  }
  return recorded;
}

/** Files the first tasks where the kit keeps them: issues, each on the default board in Todo, or, unless the kit's pull request appended them to its task file, a list the owner adds to the kit's own place; then, with the bot channel and the default roadmap, the roadmap rows. `steps` are those of `stepsOf`. */
export async function fileRoadmap({ root, spec, record, say, steps }) {
  const tasks = spec.firstTasks;
  if (tasks.length === 0) say('The spec names no first task: the roadmap starts empty.');
  const recorded = steps.tasks === 'issues' ? fileIssues({ root, spec, record, say, steps }) : null;
  if (recorded === null && tasks.length > 0 && !record.state.kit?.tasks) for (const line of taskListLines(steps.tasks, tasks)) say(line);
  if (steps.roadmap === 'none') say(NO_ROADMAP);
  else if (steps.roadmap === 'own' || recorded === null) say(OWN_ROADMAP);
  else if (spec.owner.channel === 'bot') await addRows(root, spec, record.state.board.number, { tasks, recorded, save: record.save, say });
  else if (steps.asks) say(addProjectLines(spec)[0]);
}
