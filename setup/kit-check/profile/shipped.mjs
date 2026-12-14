// The profile the creator ships, the one of the default kit at the tag the creator pins.

import { fileURLToPath } from 'node:url';
import { readProfile } from './format.mjs';

export const SHIPPED_PROFILE = fileURLToPath(new URL('./autopilot-kit.json', import.meta.url));

export const shippedProfile = () => readProfile(SHIPPED_PROFILE);
