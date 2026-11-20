// Every line of the checklist, in its order, one module per category.

import { BOARD_LINES } from './flow/board.mjs';
import { CHECK_LINES } from './flow/checks.mjs';
import { CYCLE_LINES } from './flow/cycle.mjs';
import { FORM_LINES } from './rules/form.mjs';
import { LANGUAGE_LINES } from './rules/language.mjs';
import { RESTRICTION_LINES } from './team/restrictions.mjs';
import { ROLE_LINES } from './team/roles.mjs';
import { TOOL_LINES } from './team/tools.mjs';

export const LINES = [...ROLE_LINES, ...TOOL_LINES, ...RESTRICTION_LINES, ...CYCLE_LINES, ...BOARD_LINES, ...CHECK_LINES, ...FORM_LINES, ...LANGUAGE_LINES];

export const LINE_IDS = LINES.map(({ id }) => id);
