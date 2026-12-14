// Refuses a task number in any text of the spec, since the team record holds the whole spec and the kit's form check refuses one there.

import { taskReferences } from '../../../.kit/kit/scripts/form/task-references.mjs';
import { refuse } from '../fields.mjs';

/** Every text of `value` with the field that holds it. */
export function* textsOf(value, field) {
  if (typeof value === 'string') yield { text: value, field };
  else if (Array.isArray(value)) for (const [index, item] of value.entries()) yield* textsOf(item, `${field}[${index}]`);
  else if (value !== null && typeof value === 'object') for (const [key, item] of Object.entries(value)) yield* textsOf(item, field ? `${field}.${key}` : key);
}

/** Refuses the first text of `raw` that holds an issue number or a PHA number. */
export function refuseTaskReferences(raw) {
  for (const { text, field } of textsOf(raw, '')) {
    if (taskReferences(field, text).length > 0) refuse(field, 'holds a task number, which the form check refuses in the team record: name the task by its title');
  }
}
