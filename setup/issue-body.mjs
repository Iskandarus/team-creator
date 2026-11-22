// The body of a first task's issue by the project's task template: its goal, its slug, and the test cases left to the test designer.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const TASK_TEMPLATE = '.github/ISSUE_TEMPLATE/task.md';
export const CASES_PLACEHOLDER = 'To be written by the test designer before the work.';
const LATER = 'To be written before the work.';
const KIT_TEMPLATE = new URL('../.kit/kit/.github/ISSUE_TEMPLATE/task.md', import.meta.url);
const SLUG_LINE = 'Slug: `<slug>` (branch `<role>/<slug>`, test case IDs `TC-<slug>-<nn>`)';

/** The task template of the project, or the kit's when the project has none. */
export function taskTemplate(root) {
  const own = join(root, TASK_TEMPLATE);
  return readFileSync(existsSync(own) ? own : KIT_TEMPLATE, 'utf8').replace(/\r\n/g, '\n');
}

function sections(template) {
  const text = template.replace(/^---\n[\s\S]*?\n---\n/, '');
  return text.split(/^(?=## )/m).filter((part) => part.startsWith('## ')).map((part) => {
    const [heading, ...rest] = part.split('\n');
    return { heading: heading.slice(3).trim(), text: rest.join('\n') };
  });
}

export function issueBody(template, task, { index, count }) {
  const parts = sections(template);
  const slugLine = (parts.flatMap(({ text }) => text.split('\n')).find((line) => line.startsWith('Slug:')) ?? SLUG_LINE).replaceAll('<slug>', task.slug);
  const context = `The owner named this task ${index + 1} of the ${count} first tasks of the roadmap when the team was built.\n\n${slugLine}`;
  const filled = parts.map(({ heading }) => {
    if (heading === 'Goal') return [heading, task.goal];
    if (heading === 'Context') return [heading, context];
    if (heading === 'Test cases') return [heading, CASES_PLACEHOLDER];
    return [heading, LATER];
  });
  if (!filled.some(([heading]) => heading === 'Goal')) filled.unshift(['Goal', task.goal]);
  if (!filled.some(([heading]) => heading === 'Context')) filled.splice(1, 0, ['Context', context]);
  if (!filled.some(([heading]) => heading === 'Test cases')) filled.push(['Test cases', CASES_PLACEHOLDER]);
  return filled.map(([heading, text]) => `## ${heading}\n\n${text}\n`).join('\n');
}
