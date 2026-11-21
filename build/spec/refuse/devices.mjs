// Refuses a choice not taken that names a phone emulator or simulator while the project checks on no such device, so no foreign device reaches the team's texts.

import { refuse } from '../fields.mjs';

const DEVICE_WORDS = /\b(?:emulators?|simulators?)\b/i;

function* textsOf(value, field) {
  if (typeof value === 'string') yield [value, field];
  else if (Array.isArray(value)) for (const [index, item] of value.entries()) yield* textsOf(item, `${field}[${index}]`);
  else if (value !== null && typeof value === 'object') for (const [key, item] of Object.entries(value)) yield* textsOf(item, field ? `${field}.${key}` : key);
}

/** Refuses the first choice not taken of `raw` that names an emulator or a simulator when `device` is not an emulator check. */
export function refuseForeignDevices(raw, device) {
  if (device.kind === 'emulator') return;
  for (const [text, field] of textsOf(raw.notTaken ?? [], 'notTaken')) {
    if (DEVICE_WORDS.test(text)) refuse(field, 'names an emulator or a simulator, a device this project does not check on: say the choice in the project\'s own terms, as "no phone tester"');
  }
}
