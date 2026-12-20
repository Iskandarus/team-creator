// The profile the creator ships, the one of the default kit at the tag the creator pins.

import { fileURLToPath } from 'node:url';
import { readProfile } from './format.mjs';

export const SHIPPED_PROFILE = fileURLToPath(new URL('./autopilot-kit.json', import.meta.url));

/** The spellings of the owner's kit; any other source is a foreign kit and is checked. */
export const OWNERS_KIT = ['https://github.com/Iskandarus/autopilot-kit', 'https://github.com/Iskandarus/autopilot-kit.git', 'git@github.com:Iskandarus/autopilot-kit.git'];

export const isOwnersKit = (source) => OWNERS_KIT.includes(source);

export const shippedProfile = () => readProfile(SHIPPED_PROFILE);

/** Whether `kit`, as the spec reader gives it, is the copy the creator pins. */
export const isPinnedKit = (kit) => kit === null || (isOwnersKit(kit.source) && kit.ref === shippedProfile().pin.tag);
