import i18next from 'i18next';
import { MAPPING_PRESETS } from '@/components/Defaults/mappingPresets';
import { getHostSourceType } from '@/components/Inputs/inputRegistry';
import { proto } from '@/components/SettingsContext/config';
import { truncateProfileName } from '@/components/SettingsContext/profileName';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { wiredGpio, wiredInput } from '../wiredInputs';

const INSTRUMENT_TYPES = {
  guitar: [proto.SubType.GuitarHeroGuitar, proto.SubType.RockBandGuitar],
  drums: [proto.SubType.GuitarHeroDrums, proto.SubType.RockBandDrums],
};

export type Instrument = 'guitar' | 'drums';

// Whether a profile is a guitar or drums, which the games below can be set up from
export function instrumentOf(profile: proto.IProfile | undefined): Instrument | undefined {
  const type = profile?.opts?.deviceToEmulate ?? proto.SubType.Gamepad;
  return INSTRUMENT_TYPES.guitar.includes(type)
    ? 'guitar'
    : INSTRUMENT_TYPES.drums.includes(type)
      ? 'drums'
      : undefined;
}

// The games that need more than a guitar or drum profile on its own: Fortnite Festival on consoles
// and on PC, Stage Tour with a keyboard's keys, and PS2 games on a PS3
export type Game = 'console' | 'pc' | 'stageTour' | 'ps2';

// Whether a game is played with a keyboard profile, rather than the instrument's own
export const hasKeyboard = (game: Game) => game === 'console' || game === 'stageTour';

// The ones that can be set up from a profile. Only the drum keys of Stage Tour are known, and the
// PS3's PS2 mode only changes Guitar Hero guitars.
export function gamesFor(profile: proto.IProfile | undefined): Game[] {
  const instrument = instrumentOf(profile);
  if (!instrument) {
    return [];
  }
  return [
    'console',
    'pc',
    ...(instrument === 'drums' ? ['stageTour' as const] : []),
    ...(profile?.opts?.deviceToEmulate === proto.SubType.GuitarHeroGuitar ? ['ps2' as const] : []),
  ];
}

// What's been picked for one guitar or drum profile
export interface GameChoice {
  games: Game[];
  // The Festival parts to play on consoles, each getting a keyboard profile of its own
  parts?: FestivalPart[];
  // The button held for each of them, when not the default
  buttons?: Partial<Record<GameSlot, string | null>>;
}

// The games a button can be held for, with each console Festival part having its own
export type GameSlot = FestivalPart | Exclude<Game, 'console'>;

// The mode a game needs the instrument's own profile to be forced into
const FORCED_MODES = {
  // Festival on PC takes Xbox One guitars and drum kits
  pc: proto.ConsoleMode.ModeXboxOne,
  ps2: proto.ConsoleMode.ModePs2OnPs3,
};
type ForcedGame = keyof typeof FORCED_MODES;

// The mapping presets that get a keyboard profile
type KeyboardPart = FestivalPart | 'stage_tour_drums';

// The Festival parts an instrument can play, the first being the default
export const FESTIVAL_PARTS: Record<Instrument, FestivalPart[]> = {
  guitar: ['festival_pro_guitar', 'festival_guitar'],
  drums: ['festival_pro_drums', 'festival_drums'],
};

const fullProfileName = (name: string | null | undefined, part: KeyboardPart) =>
  part === 'stage_tour_drums'
    ? i18next.t('guides.finish.games.stageTour.profileName', { name })
    : i18next.t('guides.finish.games.profileName', {
        name,
        part: i18next.t(`guides.finish.games.partShort.${part}`),
      });

// The keyboard profile a part gets, named after the profile it's made from, so each guitar or drum
// kit, and each part, can have its own
export function keyboardProfileName(name: string | null | undefined, part: KeyboardPart) {
  const full = (instrument: string) => fullProfileName(instrument, part);
  // Names are short, so the instrument's is cut to fit, as the parts are told apart by what's after it
  const chars = [...(name ?? '')];
  while (chars.length > 0 && truncateProfileName(full(chars.join(''))) !== full(chars.join(''))) {
    chars.pop();
  }
  return truncateProfileName(full(chars.join('').trimEnd()));
}

// The name those profiles had when the end was cut off instead, unless that made the parts the same
function oldKeyboardProfileName(instrument: proto.IProfile, part: KeyboardPart) {
  if (part === 'stage_tour_drums') {
    return undefined;
  }
  const old = (each: FestivalPart) =>
    truncateProfileName(fullProfileName(instrument.opts?.name, each));
  const parts = FESTIVAL_PARTS[instrumentOf(instrument) ?? 'guitar'];
  return parts.some((each) => each !== part && old(each) === old(part)) ? undefined : old(part);
}

/**
 * What a choice comes to for a profile: the buttons it can be held with, and the ones picked or
 * defaulted to for each game. The defaults all differ, so no two setups are picked by the same
 * button: a guitar's frets from the last one down, or Select then Start for drums, which kits have
 * and nobody hits by accident. They're handed out in the same order whatever is ticked, so ticking
 * another doesn't move them, unless there aren't enough buttons to leave some for the unticked ones.
 * Buttons already held for a game that isn't ticked are left alone.
 */
export function gamePlan(profile: proto.IProfile | undefined, choice: GameChoice) {
  const instrument = instrumentOf(profile) ?? 'guitar';
  const drums = instrument === 'drums';
  const buttons = holdButtons(profile);
  const frets = buttons.filter((button) => button.kind === 'fret');
  const named = (name: string) => buttons.find((button) => button.name === name);
  const preferred = [
    ...(drums ? [named('Gamepad_Back'), named('Gamepad_Start')] : [...frets].reverse()),
    ...buttons,
  ].filter((button) => button != null);
  const allParts = FESTIVAL_PARTS[instrument];
  const parts = allParts.filter((part) => (choice.parts ?? allParts.slice(0, 1)).includes(part));
  const offered = gamesFor(profile);
  const games = choice.games.filter((game) => offered.includes(game));
  const slots: GameSlot[] = [
    allParts[0],
    'pc',
    ...allParts.slice(1),
    ...offered.filter((game) => game === 'stageTour' || game === 'ps2'),
  ];
  const active = slots.filter((slot) =>
    allParts.includes(slot as FestivalPart)
      ? games.includes('console') && parts.includes(slot as FestivalPart)
      : games.includes(slot as Game)
  );
  const taken = new Set(
    slots
      .filter((slot) => !active.includes(slot))
      .flatMap((slot) => {
        const held = profile && JSON.stringify(heldFor(profile, slot));
        return buttons.filter(({ input }) => JSON.stringify(input) === held);
      })
      .map(({ name }) => name)
  );
  const used = new Set([
    ...taken,
    ...slots.map((slot) => choice.buttons?.[slot]).filter((name) => name != null),
  ]);
  const chosen = {} as Record<GameSlot, string | null>;
  for (const slot of slots) {
    const name =
      choice.buttons?.[slot] ?? preferred.find((button) => !used.has(button.name))?.name ?? null;
    if (name) {
      used.add(name);
    }
    chosen[slot] = name;
  }
  for (const slot of active) {
    chosen[slot] ??=
      preferred.find(
        ({ name }) => !taken.has(name) && !active.some((other) => chosen[other] === name)
      )?.name ?? null;
  }
  const picked = active.map((slot) => chosen[slot]);
  return {
    instrument,
    drums,
    buttons,
    allParts,
    parts,
    games,
    // What a button is held for, out of the games picked
    active,
    buttonFor: (slot: GameSlot) => chosen[slot],
    clash:
      buttons.length > 0 &&
      (new Set(picked).size < picked.length ||
        picked.some((name) => name == null || taken.has(name))),
    inputFor: (name: string | null) => buttons.find((button) => button.name === name)?.input,
  };
}

export type FestivalPart =
  'festival_guitar' | 'festival_pro_guitar' | 'festival_drums' | 'festival_pro_drums';

const FRET_NAME = /_(Green|Red|Yellow|Blue|Orange)$/;

// The profile's buttons that can be held at startup to pick one of these games: a guitar's
// frets, a kick pedal that's a switch, then buttons like Start and Select. Drum pads only send a
// hit, so they can't be held, and nor can anything whose pin hasn't been picked.
export function holdButtons(profile: proto.IProfile | undefined) {
  const seen = new Set<string>();
  const found = (profile?.mappings ?? []).flatMap((mapping) => {
    const out = mapping.mapping;
    const pin = wiredInput(useConfigStore.getState(), mapping.input)?.gpio?.pin;
    // Analog inputs only count as pressed past a point, so they're left out
    if (
      !out ||
      !mapping.input ||
      mapping.input.digitalTrigger != null ||
      (pin != null && pin < 0) ||
      wiredGpio(useConfigStore.getState(), mapping.input)?.analog
    ) {
      return [];
    }
    let name: string | undefined;
    // Translation keys, the first that exists being used
    let label: string[] | undefined;
    let kind: 'fret' | 'kick' | 'button' = 'button';
    if (out.ghButton != null || out.rbButton != null) {
      name =
        out.ghButton != null
          ? proto.GuitarHeroGuitarButtonType[out.ghButton]
          : proto.RockBandGuitarButtonType[out.rbButton!];
      if (!name || !FRET_NAME.test(name)) {
        return [];
      }
      label = [`outputs.${name}`];
      kind = 'fret';
    } else if (out.rbDrumButton != null) {
      name = proto.RockBandDrumsButtonType[out.rbDrumButton];
      label = [`outputs.${name}`];
      kind = 'kick';
    } else if (out.gamepadButton != null) {
      name = proto.GamepadButtonType[out.gamepadButton];
      // Most buttons are named per console, the d-pad only generically
      label = [`outputs.Xbox360.${name}`, `outputs.Generic.${name}`];
    }
    if (!name || !label || seen.has(name)) {
      return [];
    }
    seen.add(name);
    return [{ name, label, kind, input: mapping.input }];
  });
  const order = ['fret', 'kick', 'button'];
  return found.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}

const usb = (forcedType?: proto.ConsoleMode): proto.IProfileAssignmentInfo => ({
  consoleType: {
    consoleType: null,
    forcedType: forcedType ?? null,
    xinputOnWindows: true,
    ps4OrPs5Mode: false,
    ps4OrPs5Auto: true,
  },
});

// The parts of the guitar profile's first rule that say where its inputs come from: the connected
// controllers, and the claim on the board's own pins. Rules for these games keep these, so they read
// the same buttons and take turns with the guitar profile the same way.
function inputParts(profile: proto.IProfile) {
  return (profile.assignments?.[0]?.assignments ?? []).filter(
    (item) => getHostSourceType(item) !== null || item.localInputs != null
  );
}

// Whether a rule is the one a game adds to the instrument's own profile
const isForcedRule = (list: proto.IProfileAssignment, game: ForcedGame) =>
  (list.assignments ?? []).some((item) => item.consoleType?.forcedType === FORCED_MODES[game]) &&
  (list.assignments ?? []).some((item) => item.input != null);

// Gives the instrument's profile a rule forcing the mode a game needs while a button is held at
// startup. It goes first, as the first rule that matches is used.
export function addForcedRule(profileIdx: number, game: ForcedGame, button: proto.IInput) {
  const store = useConfigStore.getState();
  const profile = store.config.profiles?.[profileIdx];
  if (!profile) {
    return;
  }
  const rule: proto.IProfileAssignment = {
    assignments: [usb(FORCED_MODES[game]), ...inputParts(profile), { input: { input: button } }],
  };
  store.updateProfile(
    {
      ...profile,
      assignments: [
        rule,
        ...(profile.assignments ?? []).filter((list) => !isForcedRule(list, game)),
      ],
    },
    profileIdx
  );
}

// The profile's inputs as the keys a part uses. Empty when none of them have one.
function keysFor(profile: proto.IProfile | undefined, part: KeyboardPart) {
  const preset = MAPPING_PRESETS.find((p) => p.id === part);
  const seen = new Set<string>();
  return (preset ? (profile?.mappings ?? []) : [])
    .filter((mapping) => !mapping.disabled)
    .flatMap((mapping) => preset!.convert(mapping))
    .filter((mapping) => {
      const key = JSON.stringify(mapping);
      return !seen.has(key) && !!seen.add(key);
    });
}

// Where the keyboard profile made from an instrument's for a part is, or -1. Two instruments can have
// the same name, eg one on USB and one direct-wired, so then it has to read the same controller too.
function keyboardProfileIndex(
  profiles: proto.IProfile[],
  instrument: proto.IProfile,
  part: KeyboardPart
) {
  const name = keyboardProfileName(instrument.opts?.name, part);
  const names = [name, oldKeyboardProfileName(instrument, part)];
  const shared =
    profiles.filter((p) => instrumentOf(p) && keyboardProfileName(p.opts?.name, part) === name)
      .length > 1;
  const source = JSON.stringify(inputParts(instrument));
  return profiles.findIndex(
    (p) =>
      names.includes(p.opts?.name ?? undefined) &&
      p.opts?.deviceToEmulate === proto.SubType.KeyboardMouse &&
      (!shared || JSON.stringify(inputParts(p)) === source)
  );
}

// The button already held for a game from a guitar or drum profile, if it's been set up
function heldFor(instrument: proto.IProfile, slot: GameSlot) {
  const profiles = useConfigStore.getState().config.profiles ?? [];
  const rule =
    slot === 'pc' || slot === 'ps2'
      ? instrument.assignments?.find((list) => isForcedRule(list, slot))
      : // One that's still to be added can't have any, even if it shares its name with one that does
        profiles.some((p) => p.opts?.uid === instrument.opts?.uid)
        ? profiles[
            keyboardProfileIndex(
              profiles,
              instrument,
              slot === 'stageTour' ? 'stage_tour_drums' : slot
            )
          ]?.assignments?.[0]
        : undefined;
  return rule?.assignments?.find((item) => item.input != null)?.input?.input;
}

// Whether a game has been set up from a guitar or drum profile
export function hasGame(profiles: proto.IProfile[], instrument: proto.IProfile, game: Game) {
  const type = instrumentOf(instrument);
  if (!type) {
    return false;
  }
  if (game === 'pc' || game === 'ps2') {
    return (instrument.assignments ?? []).some((list) => isForcedRule(list, game));
  }
  const parts: KeyboardPart[] = game === 'console' ? FESTIVAL_PARTS[type] : ['stage_tour_drums'];
  return parts.some((part) => keyboardProfileIndex(profiles, instrument, part) !== -1);
}

// The keyboard profiles a choice adds, and the button held for each
export function keyboardParts({ active }: ReturnType<typeof gamePlan>) {
  return active.flatMap((slot): { slot: GameSlot; part: KeyboardPart }[] =>
    slot === 'pc' || slot === 'ps2'
      ? []
      : [{ slot, part: slot === 'stageTour' ? 'stage_tour_drums' : slot }]
  );
}

// Whether every keyboard profile a choice adds has something to press
export function gamesConvert(profile: proto.IProfile | undefined, choice: GameChoice) {
  return keyboardParts(gamePlan(profile, choice)).every(
    ({ part }) => keysFor(profile, part).length > 0
  );
}

/**
 * Sets up what's been picked for the guitar or drum profile with this uid. Returns false if a
 * keyboard profile couldn't be made. Profiles are found by uid as the keyboard ones go above,
 * moving the rest down.
 */
export function applyGames(uid: number, choice: GameChoice) {
  const idx = () =>
    (useConfigStore.getState().config.profiles ?? []).findIndex((p) => p.opts?.uid === uid);
  const plan = gamePlan(useConfigStore.getState().config.profiles?.[idx()], choice);
  for (const game of ['pc', 'ps2'] as const) {
    const input = plan.inputFor(plan.buttonFor(game));
    if (plan.active.includes(game) && input) {
      addForcedRule(idx(), game, input);
    }
  }
  let converted = true;
  for (const { slot, part } of keyboardParts(plan)) {
    const input = plan.inputFor(plan.buttonFor(slot));
    if (input) {
      converted &&= addKeyboardProfile(idx(), part, input);
    }
  }
  return converted;
}

// Festival on consoles needs a keyboard, as consoles only let keyboards skip authentication, and
// Stage Tour can be played with one. This adds (or redoes) a keyboard profile for a part above the
// guitar or drum one, with its inputs converted to the game's keys, used while a button is held at
// startup. Returns false, adding nothing, when none of the profile's inputs have a key, eg as it
// isn't the guitar or drums.
export function addKeyboardProfile(guitarIdx: number, part: KeyboardPart, button: proto.IInput) {
  const store = useConfigStore.getState();
  const guitar = store.config.profiles?.[guitarIdx];
  if (!guitar) {
    return false;
  }
  const name = keyboardProfileName(guitar.opts?.name, part);
  const mappings = keysFor(guitar, part);
  if (mappings.length === 0) {
    return false;
  }
  const keyboard = (profile: proto.IProfile): proto.IProfile => ({
    ...profile,
    opts: {
      ...profile.opts,
      name,
      deviceToEmulate: proto.SubType.KeyboardMouse,
      faceButtonMappingMode: guitar.opts?.faceButtonMappingMode,
      deviceSlotIdVersion: guitar.opts?.deviceSlotIdVersion,
      setUp: true,
    },
    assignments: [{ assignments: [usb(), ...inputParts(guitar), { input: { input: button } }] }],
    mappings,
    leds: [],
  });

  // Running it again redoes the keyboard profile instead of adding a second one
  const existing = keyboardProfileIndex(store.config.profiles ?? [], guitar, part);
  const update = (idx: number) =>
    store.updateProfile(keyboard(useConfigStore.getState().config.profiles![idx]), idx);
  if (existing !== -1) {
    update(existing);
    return true;
  }
  store.addProfile();
  const added = useConfigStore.getState();
  const newIdx = added.currentProfile;
  update(newIdx);
  // Above the guitar profile, so holding the button picks it before the guitar's own rule
  added.moveProfile(newIdx, guitarIdx);
  added.setActiveProfile((guitarIdx + 1).toString(), 0);
  return true;
}
