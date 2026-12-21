// One version of a kit read at its tag for a team: the creator's pinned copy for the owner's kit at the pin, else fetched once and described by the file it carries, or, for a version that carries none, by the shipped profile less what it lacks, a kit of another source passing the fixed contract first; nothing of the kit runs.

import { pinnedPaths } from '../../../build/kit-lines.mjs';
import { pinnedSeed } from '../../../build/render/kit/seeds.mjs';
import { SpecError } from '../../../build/spec/fields.mjs';
import { missingItems, unfitLacks } from '../check.mjs';
import { CONTRACT } from '../contract.mjs';
import { filesOf, withKitAt } from '../pin.mjs';
import { carriedText, describeOpened } from '../profile/carried/kit.mjs';
import { DescriptionError } from '../profile/carried/description.mjs';
import { startingText } from '../profile/carried/places.mjs';
import { isOwnersKit, shippedProfile } from '../profile/shipped.mjs';
import { PINNED_FILES, filesOf as cloudFilesOf, settingFilesOf } from '../settings/held.mjs';
import { textUnder } from '../settings/clouds.mjs';
import { isTeamsField } from '../settings/table.mjs';
import { projectPath } from '../profile/project/into.mjs';

const RUN_ON = 'checks.runOn';
import { ownDescriptionStop, lacksStop, unreadStop } from './stops.mjs';

/** Whether `{source, tag}` is the owner's kit at the tag the creator pins, which is read from its own copy. */
export const isPinnedVersion = ({ source, tag }) => isOwnersKit(source) && tag === shippedProfile().pin.tag;

/** A reader of the seeds held in `files`, a map of path to entry with its bytes. */
function readerOf(files, seeds) {
  const texts = new Map(seeds.filter(({ path }) => files.get(path)?.bytes !== undefined).map(({ path }) => [path, String(files.get(path).bytes).replace(/\r\n/g, '\n')]));
  return (path) => {
    if (!texts.has(path)) throw new Error(`the checked kit holds no seed ${path}`);
    return texts.get(path);
  };
}

/** `profile` without every seed of a file one of whose items the shipped profile names and the version lacks, so the creator's own template stands in for it. */
function withWholeSeeds(profile) {
  const kept = new Set(profile.install.seeds.map(({ item }) => item));
  const broken = new Set(shippedProfile().install.seeds.filter(({ item }) => !kept.has(item)).map(({ path }) => path));
  return { ...profile, install: { ...profile.install, seeds: profile.install.seeds.filter(({ path }) => !broken.has(path)) } };
}

/** The items of the fixed contract the opened kit lacks, the manifest alone when the pinned installer's rules refuse it. */
function contractLacks(opened) {
  try {
    return missingItems(filesOf(opened, 'manifest', CONTRACT.map(({ path }) => path)));
  } catch (error) {
    const lacks = unfitLacks(error);
    if (lacks === undefined) throw error;
    return lacks;
  }
}

/** The version read from the opened kit, or what stops it: `{lacks}` of the contract, or the answer of the description as `describeOpened` gives it. */
function fromOpened(opened) {
  let carried;
  try {
    carried = carriedText(opened);
  } catch (error) {
    if (error instanceof DescriptionError) return { commit: opened.commit, by: 'kit', reason: error.message };
    throw error;
  }
  if (carried === undefined && !isOwnersKit(opened.source)) {
    const lacks = contractLacks(opened);
    if (lacks.length > 0) return { lacks };
  }
  return describeOpened(opened, settingFilesOf);
}

/** The settings of the description `read` gives that the owner may be asked about, and its places left out with those on a field the team's own answers fill. */
function askedOf({ settings = [], leftOut = [], placeOf }) {
  const onTeamFields = settings.flatMap(({ field }, index) => (isTeamsField(field) ? [placeOf(`settings[${index}]`)] : []));
  return { settings: settings.filter(({ field }) => !isTeamsField(field)), leftOut: [...leftOut, ...onTeamFields] };
}

/** The clouds the description's setting of where the checks run names, each with its page as a path of the project and the text of its section in `files`, a map of a path of the kit to its entry. */
function describedClouds(settings, files, { install: { into } }) {
  const clouds = settings.find(({ field }) => field === RUN_ON)?.clouds ?? [];
  return clouds.map(({ name, file, section }) => ({ name, steps: textUnder(files.get(file), section), file: projectPath(into, file) }));
}

/** The pinned copy of the owner's kit, at the commit the source listed for its tag when it was asked. */
const pinnedVersion = (named, commit) => ({ ...named, ...(commit === undefined ? {} : { commit }), by: 'pinned', profile: shippedProfile(), settings: [], leftOut: [], seed: pinnedSeed, files: PINNED_FILES, ships: pinnedPaths() });

/** The paths the default kit, the owner's installed by its manifest, gives a project at this version; none for any other kit. */
const shipsOf = ({ source }, profile, files) => (isOwnersKit(source) && profile.install.way === 'manifest' ? [...files.keys()] : []);

/** The kit at the version `named`, `{source, tag}`, with `commit`, the one its source listed, when that was asked: `{source, tag, commit, by, profile, settings, leftOut, seed, files, ships}`, how it is described (`pinned`, `kit` or `shipped`), the reader of its seeds, its files as the reader of the clouds takes them, and the paths the default kit gives a project; stops with a SpecError, naming the version, when it cannot be read or does not hold what it must. */
export function readVersion(named, commit) {
  if (isPinnedVersion(named)) return pinnedVersion(named, commit);
  const read = withKitAt({ source: named.source, pin: { tag: named.tag } }, fromOpened);
  if (read.lacks !== undefined) throw new SpecError(lacksStop(named, read.lacks));
  if (read.reason !== undefined && read.by === 'kit') throw new SpecError(ownDescriptionStop(named, { reason: read.reason }));
  if (read.reason !== undefined) throw new SpecError(unreadStop(named, read.reason));
  if (read.missing !== undefined && read.by === 'kit') throw new SpecError(ownDescriptionStop(named, { missing: read.missing }));
  if (read.missing !== undefined) throw new SpecError(lacksStop(named, read.missing));
  const profile = read.by === 'shipped' ? withWholeSeeds(read.profile) : read.profile;
  const { settings, leftOut } = askedOf(read);
  return {
    ...named,
    commit: read.commit,
    by: read.by,
    profile,
    settings,
    leftOut,
    seed: readerOf(read.files, [...profile.install.seeds, ...startingText(profile.capabilities)]),
    files: { ...cloudFilesOf(read.files, profile), clouds: describedClouds(settings, read.files, profile) },
    ships: shipsOf(named, profile, read.files),
  };
}
