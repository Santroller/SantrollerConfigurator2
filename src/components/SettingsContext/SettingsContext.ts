/// <reference types="w3c-web-hid" />
import { createContext, useContext } from 'react';
import i18next from 'i18next';
import { current, immerable } from 'immer';
import { create, useStore, type StoreApi } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { isPinnedProfile, profileInsertIndex } from '@/components/SettingsContext/pinnedProfiles';

import type {} from '@redux-devtools/extension';

import { Reader } from 'protobufjs/minimal';
import { decodeBlock, encodeBlock, UF2BlockData } from 'uf2';
import {
  DeviceStatusLike,
  getAssignmentHostType,
  getDefaultMappings,
} from '@/components/Defaults/defaultMappings';
import {
  getPresetKeyLabels,
  getPresetMappings,
  MAPPING_PRESETS,
} from '@/components/Defaults/mappingPresets';
import {
  createDeviceConfig,
  getDeviceName,
  getDevicePins,
  getDeviceStatusLabel,
  isDeviceKind,
  isSingletonDeviceKind,
} from '@/components/Devices/deviceRegistry';
import { pinsMask } from '@/components/Devices/matrixPins';
import {
  detectedInput,
  detectInputCommand,
  DetectInputRequest,
} from '@/components/Inputs/inputDetection';
import {
  getProfileSlotIds,
  getProfileSlotKey,
  getProfileSlots,
  inputUsesDevice,
  lacksSlotIds,
  moveWiiDrumNotesToMidiSlot,
  ProfileSlot,
  setHeldInputResolver,
  SLOT_ID_VERSION_LATEST,
  withSlotMidiChannel,
} from '@/components/Inputs/inputRegistry';
import { migrateMidiVelocityFloors } from '@/components/Inputs/midiVelocityFloor';
import { migrateSlotIds, remapEditedSlotIds } from '@/components/Inputs/slotRemap';
import {
  createLabelConfig,
  getLabelKind,
  getNextLabelId,
  labelInProfile,
} from '@/components/Labels/labelRegistry';
import { BuilderDeviceConfig, BuilderToolConfig } from '@/components/Legacy/builderConfig';
import { importLegacyConfigs, LegacyImportOptions } from '@/components/Legacy/importLegacyConfig';
import { legacyErrorReason, legacyWarning, LegacyWarning } from '@/components/Legacy/warnings';
import { applyPinPairEvent, PinPairs } from '@/components/PinScanner/pinPairs';
import { CRC32 } from '@/CRC32.js';
import { splitExtraTargets } from './assignmentTargets';
import { BluetoothConfigDevice } from './BluetoothConfigDevice';
import { syncEditedCalibrations, unifyCalibrations } from './calibrationSync';
import { proto } from './config.js';
import { couldBeConfiguredController, rememberController } from './controllerIdentity';
import { swapFaceButtonInputs as fixInput } from './faceButtonSwap';
import { needsUf2BeforeOta, parseVersionReport, supportsConfigSeek } from './firmwareVersion';
import {
  AUTH_WORKER_BASE,
  cancelDesktopGithubLogin,
  checkGithubAccess,
  encodeBase64Url,
  isDesktopApp,
  loginWithGithubDesktop,
  refreshGithubToken,
  sha256Base64Url,
  StoredAuth,
} from './githubAuth';
import { KeepaliveTimer, startKeepaliveTimer, stopKeepaliveTimer } from './keepaliveTimer';
import { migrateLedPatterns } from './ledPatternEffect';
import { mergeProfiles } from './mergeProfiles';
import { truncateProfileName } from './profileName';
import {
  fetchBundledRadioFirmware,
  radioFirmwareStatus,
  radioFirmwareVersionOf,
} from './radioFirmware';
import { savedDeviceName, savedManufacturerName, savedSellerConfig } from './savedConfigFields';
import {
  cacheBrandingEntry,
  cachedBrandingEntry,
  ConfigStreamError,
  ConfigStreamIo,
  ConfigStreamResult,
  decodeSellerEntry,
  encodeMainConfig,
  PendingBranding,
  readBrandingEntry,
  readConfigStream,
} from './sellerBranding';
import { resizeSellerFavicon, resizeSellerLogo } from './sellerLogo';
import { migrateSelectToDpadLeft } from './starPower';
import { remapMappingsForSubType } from './subTypeMappings';
import { migrateAuxSubtypes, migrateConfigSubtypes, subtypeFromStored } from './subtypeNumbering';
import { centerTilt } from './tiltCenter';
import { fixAbsoluteTriggerDeadzones, migrateMappingTriggers } from './triggerDeadzone';
import { configFlashAddress, parseFirmwareLayout, Uf2BuildError } from './uf2Layout';
import {
  SANTROLLER_FILTER,
  WebUsbConfigDevice,
  WebUsbUnsupportedFirmwareError,
} from './WebUsbConfigDevice';

// sourceId is unique per interface (including virtual wireless controller slots), older
// firmware doesn't send it so fall back to port / interface

export function usbDeviceKey(event: proto.IUsbDeviceHotplugEvent): number {
  return event.sourceId ?? event.port! * 256 + event.interface!;
}

// Older firmware encodes SubType signed from a byte, so Unknown (255) arrives as -1, and firmware from before the
// renumbering sends the old values
export function normalizeSubType(subtype: number): proto.SubType;
export function normalizeSubType(
  subtype: number | null | undefined
): proto.SubType | null | undefined;
export function normalizeSubType(subtype: number | null | undefined) {
  return subtype == null ? subtype : subtypeFromStored(subtype & 0xff);
}

export * from './config.js';
const HID_RESPONSE_TIMEOUT_MS = 3_000;
const KEEPALIVE_INTERVAL_MS = 10;
// The debug page only shows recent output, and the tool can be left open for hours
const MAX_CONSOLE_CHARS = 100_000;
const MAX_MIDI_DEBUG_EVENTS = 1_000;

// Live values (an input's, a rule's, an LED's) can come in a report every millisecond while they
// change, and a controller's motion sensors always change. Every store update re-runs every selector
// on the page, so while the page was busy (scrolling a long profile) reports came in faster than they
// were handled: the values fell seconds behind, and took as long to catch up once the page settled.
// Only the latest of each is shown, so reports of nothing but live values are held, keeping the latest
// per input, and applied together once per frame.
const LIVE_FLUSH_FALLBACK_MS = 50;
const pendingLiveEvents = new Map<string, proto.IEvent>();
let liveFlushScheduled = false;
function liveEventKey(event: proto.IEvent) {
  if (event.axis) {
    return `axis${event.axis.id}`;
  }
  if (event.button) {
    return `button${event.button.id}`;
  }
  if (event.trigger) {
    return `trigger${event.trigger.listId}:${event.trigger.id}`;
  }
  if (event.led) {
    return `led${event.led.id}`;
  }
  if (event.activationList) {
    return `list${event.activationList.listId}`;
  }
  return null;
}
function takeLiveEvents() {
  const events = [...pendingLiveEvents.values()];
  pendingLiveEvents.clear();
  return events;
}
function queueLiveEvents(events: proto.IEvent[], apply: (events: proto.IEvent[]) => void) {
  for (const event of events) {
    const key = liveEventKey(event)!;
    // Moved to the end, so the order across inputs stays the order they last changed in
    pendingLiveEvents.delete(key);
    pendingLiveEvents.set(key, event);
  }
  if (liveFlushScheduled) {
    return;
  }
  liveFlushScheduled = true;
  let frame: number | undefined;
  // Both are set before either can run
  const flush = () => {
    clearTimeout(timer);
    if (frame !== undefined) {
      cancelAnimationFrame(frame);
    }
    liveFlushScheduled = false;
    const pending = takeLiveEvents();
    if (pending.length) {
      apply(pending);
    }
  };
  // A hidden window gets no frames, so a timer makes sure they are still applied
  const timer = setTimeout(flush, LIVE_FLUSH_FALLBACK_MS);
  if (typeof requestAnimationFrame === 'function') {
    frame = requestAnimationFrame(flush);
  }
}

const FIRMWARE_BLOCK_SIZE = 4096;
const FIRMWARE_UPLOAD_CHUNK_SIZE = 63;
// The upload fills the progress bar up to here, the rest covers the bootloader applying the update
const FIRMWARE_UPLOAD_PROGRESS_END = 50;
// How many times a streamed block is sent before giving up
const FIRMWARE_STREAMED_BLOCK_ATTEMPTS = 3;
// WebHID over bluetooth on Linux goes through the kernel's uhid, which queues 32 output reports for
// bluetoothd and drops the rest ("Output queue is full"), and a 4096 byte block is 66 of them. A keepalive
// is a write the controller acknowledges once it has handled everything queued before it, so sending one
// this often keeps the queue from filling.
const FIRMWARE_STREAMED_REPORTS_PER_BARRIER = 16;
// Roughly what the bootloader spends swapping one 4KB sector (2 erases + 2 programs)
const FIRMWARE_APPLY_MS_PER_SECTOR = 110;
const FIRMWARE_REBOOT_MS = 2_000;
const FIRMWARE_APPLY_TIMEOUT_MS = 120_000;
const FIRMWARE_APPLY_PROGRESS_INTERVAL_MS = 250;
// A file this tool ships next to the firmware, or undefined if it is missing
async function fetchShipped(file: string) {
  const response = await fetch(file, { cache: 'no-store' });
  return response.ok ? (await response.text()).trim() : undefined;
}

// Whether the firmware is the one this tool ships, or newer than it
async function checkFirmwareVersion(device: HIDDevice) {
  let version: string | undefined;
  let build: number | undefined;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      ({ version, build } = parseVersionReport(
        await receiveFeatureReport(device, proto.ReportId.ReportIdGetVersion)
      ));
      if (version) {
        break;
      }
    } catch (e) {
      if (attempt < 2) {
        await delay(100);
      } else {
        console.warn('Failed to read firmware version:', e);
      }
    }
  }
  try {
    const [latestVersion, latestBuild] = await Promise.all([
      fetchShipped('commit.hash'),
      fetchShipped('commit.build'),
    ]);
    const shippedBuild = Number(latestBuild) || undefined;
    const latest = !!version && version === latestVersion?.substring(0, 8);
    // newer firmware than this tool has, so updating would go backwards
    const newer = !latest && !!build && !!shippedBuild && build > shippedBuild;
    return { version, build, latest, newer };
  } catch (e) {
    console.log(e);
    return { version, build, latest: false, newer: false };
  }
}
let firmwareApplyTimer: ReturnType<typeof setInterval> | undefined;
// How long to wait for the controller to come back after it reloads
const RELOAD_RECONNECT_TIMEOUT_MS = 10000;
// The firmware gives up on a detect after 10 seconds without saying so, so stop waiting then too
const DETECT_TIMEOUT_MS = 10000;
let detectTimer: ReturnType<typeof setTimeout> | undefined;
let reloadReconnectTimer: ReturnType<typeof setTimeout> | undefined;
function stopReloadReconnectTimer() {
  if (reloadReconnectTimer) {
    clearTimeout(reloadReconnectTimer);
    reloadReconnectTimer = undefined;
  }
}
function stopFirmwareApplyProgress() {
  if (firmwareApplyTimer) {
    clearInterval(firmwareApplyTimer);
    firmwareApplyTimer = undefined;
  }
}
// A controller can drop off USB while it's still being read, like when it applies a mode it held off
// switching to until the last connection closed. How many times to start again on what comes back
const CONNECT_ATTEMPTS = 3;
// A failed transfer can be reported just before the disconnect that caused it
const DISCONNECT_SETTLE_MS = 100;
let connectAttemptId = 0;
let lastHidArrival: { device: HIDDevice; id: number } | undefined;

// The controller that turned up since this connection attempt started, if one does in time
async function waitForHidArrival(id: number) {
  const deadline = Date.now() + RELOAD_RECONNECT_TIMEOUT_MS;
  while (id === connectAttemptId && Date.now() < deadline) {
    if (lastHidArrival?.id === id) {
      return lastHidArrival.device;
    }
    await delay(DISCONNECT_SETTLE_MS);
  }
  return undefined;
}
type DeviceType = keyof Omit<proto.IDevice, 'deviceid' | 'gate' | 'syncCalibration'>;
// The fields every device has, so the one left is its kind
const NON_KIND_DEVICE_FIELDS = new Set(['deviceid', 'gate', 'syncCalibration']);
class HidResponseTimeoutError extends Error {}
// The config came back incomplete or corrupted, so reading it again may work
class ConfigReadError extends Error {}
// Another configurator has the controller open over the other transport (USB or bluetooth)
class ConfigInUseError extends Error {}
const CONFIG_READ_ATTEMPTS = 3;
// How often to check whether the other configurator has closed
const IN_USE_RETRY_MS = 2000;
let inUseRetryTimer: ReturnType<typeof setTimeout> | undefined;
function stopInUseRetryTimer() {
  if (inUseRetryTimer) {
    clearTimeout(inUseRetryTimer);
    inUseRetryTimer = undefined;
  }
}

const equals = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((val, index) => val === b[index]);
function withHidTimeout<T>(operation: Promise<T>, description: string): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeout = setTimeout(
      () => reject(new HidResponseTimeoutError(`Timed out waiting for controller ${description}`)),
      HID_RESPONSE_TIMEOUT_MS
    );
  });

  return Promise.race([operation, timeoutPromise]).finally(() => {
    if (timeout) {
      clearTimeout(timeout);
    }
  });
}

// For logging what a report actually contained
// Whether a stored bluetooth TLV entry is a bond for this address, the same way the firmware's
// BtTlvStorage::delete_tags_for_mac matches them (BTL: classic link keys, BTD: LE device db entries)
function isBondForMac(entry: proto.IBluetoothTlvEntry, mac: Uint8Array): boolean {
  const prefix = ((entry.tag ?? 0) & 0xffffff00) >>> 0;
  const value = entry.value ?? new Uint8Array();
  const tagPrefix = (c: string) => ((0x42 << 24) | (0x54 << 16) | (c.charCodeAt(0) << 8)) >>> 0;
  const matchesAt = (offset: number) =>
    value.length >= offset + 6 && mac.every((byte, i) => value[offset + i] === byte);
  return (prefix === tagPrefix('L') && matchesAt(4)) || (prefix === tagPrefix('D') && matchesAt(8));
}

function hexBytes(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(' ');
}

// Bond keys only work with the radio they were made on, so they're left out of anything that can be
// shared or flashed onto another device
function withoutPairings(aux: proto.IAuxConfigBlock): proto.IAuxConfigBlock {
  // The auth trace is about this device's last console session, not something to share either
  return { ...aux, bluetoothStates: [], tlvEntries: [], authTrace: null };
}

function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

function receiveFeatureReport(device: HIDDevice, reportId: number) {
  return withHidTimeout(device.receiveFeatureReport(reportId), 'response');
}

// The profiles the device is running, and a mode an active profile forces that it held off switching
// to, as that would drop the tool's connection
async function readActiveProfiles(
  device: HIDDevice
): Promise<{ activeProfiles: number[]; deferredMode: proto.ConsoleMode | null }> {
  let payload: Uint8Array | undefined;
  try {
    const profileData = await receiveFeatureReport(
      device,
      proto.ReportId.ReportIdGetActiveProfiles
    );
    payload = new Uint8Array(
      profileData.buffer,
      profileData.byteOffset,
      profileData.byteLength
    ).slice(1);
    if (payload.length > 0) {
      const resp = proto.GetActiveProfiles.decodeDelimited(payload);
      return { activeProfiles: resp.profiles || [], deferredMode: resp.deferredMode ?? null };
    }
  } catch (e) {
    console.error(
      `Failed to get active profiles (${payload?.length ?? 0} bytes: ${hexBytes(payload ?? new Uint8Array())})`,
      e
    );
  }
  return { activeProfiles: [], deferredMode: null };
}

// Feature reports can come back zero padded out to their declared size (depending on the platform and
// transport), which plain protobuf decoding misreads. Zero is never a valid protobuf tag, so the message
// ends at the first one.
function withoutPadding(bytes: Uint8Array): Uint8Array {
  const reader = Reader.create(bytes);
  try {
    while (reader.pos < reader.len) {
      const fieldStart = reader.pos;
      const tag = reader.uint32();
      if (tag === 0) {
        return bytes.subarray(0, fieldStart);
      }
      reader.skipType(tag & 7);
    }
  } catch {
    // malformed, leave it for the decoder to report
  }
  return bytes;
}

function collectionHasFeatureReport(collection: HIDCollectionInfo, reportId: number): boolean {
  return (
    !!collection.featureReports?.some((report) => report.reportId === reportId) ||
    !!collection.children?.some((child) => collectionHasFeatureReport(child, reportId))
  );
}

function reportByteLength(report: HIDReportInfo): number | undefined {
  const bitLength = report.items?.reduce(
    (total, item) => total + (item.reportSize ?? 0) * (item.reportCount ?? 0),
    0
  );
  return bitLength ? Math.ceil(bitLength / 8) : undefined;
}

function findOutputReport(
  collection: HIDCollectionInfo,
  reportId: number
): HIDReportInfo | undefined {
  return (
    collection.outputReports?.find((report) => report.reportId === reportId) ??
    collection.children
      ?.map((child) => findOutputReport(child, reportId))
      .find((report): report is HIDReportInfo => !!report)
  );
}

function findFeatureReport(
  collection: HIDCollectionInfo,
  reportId: number
): HIDReportInfo | undefined {
  return (
    collection.featureReports?.find((report) => report.reportId === reportId) ??
    collection.children
      ?.map((child) => findFeatureReport(child, reportId))
      .find((report): report is HIDReportInfo => !!report)
  );
}

function findFastFirmwareUploadReports(device: HIDDevice): {
  outputReport?: HIDReportInfo;
  featureReport?: HIDReportInfo;
} {
  for (const collection of device.collections) {
    if (collectionHasFeatureReport(collection, proto.ReportId.ReportIdUpdateFirmware)) {
      const outputReport = findOutputReport(collection, proto.ReportId.ReportIdUploadFirmware);
      const featureReport = findFeatureReport(collection, proto.ReportId.ReportIdUploadFirmware);
      return { outputReport, featureReport };
    }
  }
  return {};
}

// Controller types that can pick PS3 mode on a PS4/5, as some PS4 games take their PS3 versions without auth:
// Rock Band 4 takes PS3 instruments, and many racing games take the G27 a wheel shows up as in PS3 mode.
// Every other type always runs in PS4/5 mode there.
export const ps3FallbackSubtypes = [
  proto.SubType.GuitarHeroDrums,
  proto.SubType.RockBandDrums,
  proto.SubType.GuitarHeroGuitar,
  proto.SubType.RockBandGuitar,
  proto.SubType.Wheel,
];
// The PS4/5 controller type setting: PS3, PS4/5, or auto (PS4/5 only while an auth device is plugged in)
export type Ps4ModeValue = 'false' | 'true' | 'auto';
export function ps4ModeValue(
  consoleType: { ps4OrPs5Mode?: boolean | null; ps4OrPs5Auto?: boolean | null } | null | undefined
): Ps4ModeValue {
  if (consoleType?.ps4OrPs5Auto) {
    return 'auto';
  }
  return consoleType?.ps4OrPs5Mode ? 'true' : 'false';
}
export function ps4ModeFields(value: Ps4ModeValue) {
  return { ps4OrPs5Mode: value === 'true', ps4OrPs5Auto: value === 'auto' };
}
// Only exist as HID devices, so they always stay in HID mode on Windows
export const hidOnlySubtypes = [
  proto.SubType.KeyboardMania,
  proto.SubType.DrawingTablet,
  proto.SubType.DrawsomeTablet,
];
export class MappingStatus {
  [immerable] = true;
  constructor(id: number, mapping: proto.IMapping) {
    this.id = id;
    this.mapping = mapping;
    this.state = 0;
    this.stateRaw = 0;
  }
  id: number;
  mapping: proto.IMapping;
  state: number;
  stateRaw: number;
}
export class LedStatus {
  [immerable] = true;
  constructor(id: number, led: proto.ILed) {
    this.id = id;
    this.led = led;
    this.state = 0;
    this.stateRaw = 0;
  }
  id: number;
  led: proto.ILed;
  state: number;
  stateRaw: number;
}
export class ActivationStatus {
  [immerable] = true;
  constructor(id: number, activation: proto.IProfileAssignmentInfo) {
    this.id = id;
    this.activation = activation;
    this.state = false;
    this.stateRaw = 0;
  }
  id: number;
  activation: proto.IProfileAssignmentInfo;
  state: boolean;
  stateRaw: number;
}
export class ActivationListStatus {
  [immerable] = true;
  constructor(id: number) {
    this.id = id;
    this.state = false;
  }
  id: number;
  state: boolean;
}
export class DeviceStatus {
  [immerable] = true;
  constructor(id: string, type: DeviceType, device: proto.IDevice, parentId?: string) {
    this.id = id;
    this.type = type;
    this.device = device;
    this.parentId = parentId;
    this.wiiExtType = proto.WiiExtType.WiiNoExtension;
    this.usbDevices = {};
    this.btDevices = {};
    this.ps2CntType = proto.PS2ControllerType.PS2ControllerTypeUnknown;
    this.snesCntType = proto.SNESControllerType.SNESControllerNone;
    this.joybusCntType = proto.JoybusControllerType.JoybusControllerNone;
    this.cycleState = 0;
    this.toggleState = false;
    this.crkdDrumCalibration = {
      [proto.CrkdDrumCalibrationType.RawValue]: {
        redPad: 0,
        yellowPad: 0,
        bluePad: 0,
        greenPad: 0,
        orangePad: 0,
        yellowCymbal: 0,
        blueCymbal: 0,
        greenCymbal: 0,
        kick1: 0,
        kick2: 0,
      },
      [proto.CrkdDrumCalibrationType.HoldTick]: {
        redPad: 0,
        yellowPad: 0,
        bluePad: 0,
        greenPad: 0,
        orangePad: 0,
        yellowCymbal: 0,
        blueCymbal: 0,
        greenCymbal: 0,
        kick1: 0,
        kick2: 0,
      },
      [proto.CrkdDrumCalibrationType.Debounce]: {
        redPad: 0,
        yellowPad: 0,
        bluePad: 0,
        greenPad: 0,
        orangePad: 0,
        yellowCymbal: 0,
        blueCymbal: 0,
        greenCymbal: 0,
        kick1: 0,
        kick2: 0,
      },
      [proto.CrkdDrumCalibrationType.Min]: {
        redPad: 0,
        yellowPad: 0,
        bluePad: 0,
        greenPad: 0,
        orangePad: 0,
        yellowCymbal: 0,
        blueCymbal: 0,
        greenCymbal: 0,
        kick1: 0,
        kick2: 0,
      },
      [proto.CrkdDrumCalibrationType.Max]: {
        redPad: 0,
        yellowPad: 0,
        bluePad: 0,
        greenPad: 0,
        orangePad: 0,
        yellowCymbal: 0,
        blueCymbal: 0,
        greenCymbal: 0,
        kick1: 0,
        kick2: 0,
      },
    };
  }
  id: string;
  type: DeviceType;
  cycleState: number;
  toggleState: boolean;
  connected: boolean = false;
  updating?: boolean = false;
  updateProgress?: number = 0;
  rebooting?: boolean = false;
  // A secondary Pico on a different chip to the main one, which can't be updated from it
  wrongChip?: boolean = false;
  // Battery devices: the battery percentage, once they have read it
  battery?: number;
  // Bluetooth: whether a host (PC, phone, console, or the configurator over BLE) is connected to this controller
  hostConnected?: boolean;
  device: proto.IDevice;
  parentId?: string;
  wiiExtType: proto.WiiExtType;
  ps2CntType: proto.PS2ControllerType;
  snesCntType: proto.SNESControllerType;
  joybusCntType: proto.JoybusControllerType;
  usbDevices: { [key: number]: proto.IUsbDeviceHotplugEvent };
  btDevices: { [key: number]: proto.IBtDeviceHotplugEvent };
  crkdDrumCalibration: { [key in proto.CrkdDrumCalibrationType]: proto.ICrkdCalibrationData };
  static label(status: DeviceStatus) {
    return getDeviceStatusLabel(status);
  }
  // What this device is called, more specific than its type's name where that covers several parts
  static title(status: DeviceStatus) {
    return getDeviceName(status.type, status.device);
  }
  static pins(status: DeviceStatus): number[] {
    return getDevicePins(status.device);
  }
}

// A MIDI out jack only sends, so it's never a MIDI source for a profile slot or an input
export function isMidiOutDevice(device?: proto.IDevice | null): boolean {
  return device?.midiSerial?.direction === proto.MidiSerialDirection.MidiSerialOut;
}

export function requiresAssignment(deviceType: string, device?: proto.IDevice | null): boolean {
  if (isMidiOutDevice(device)) {
    return false;
  }
  return (
    deviceType === 'bt' ||
    deviceType === 'usbHost' ||
    deviceType === 'psx' ||
    deviceType === 'wii' ||
    deviceType === 'snes' ||
    deviceType === 'joybus' ||
    deviceType === 'midiSerial' ||
    deviceType === 'bhDrum' ||
    deviceType === 'worldTourDrum'
  );
}

export function isDeviceAssigned(
  deviceType: string,
  profile?: proto.IProfile | null,
  device?: proto.IDevice | null
): boolean {
  if (!requiresAssignment(deviceType, device)) {
    return true;
  }
  if (!profile || !profile.assignments) {
    return false;
  }
  const allAssignments = profile.assignments.flatMap((x) => x.assignments ?? []);

  if (deviceType === 'bt') {
    return allAssignments.some((x) => x.bluetoothType != null || x.bluetoothDevice != null);
  }
  if (deviceType === 'usbHost') {
    return allAssignments.some(
      (x) =>
        x.usbType != null || x.usbDevice != null || x.midiChannel != null || x.midiProGuitar != null
    );
  }
  if (deviceType === 'psx') {
    return allAssignments.some((x) => x.ps2Cnt != null);
  }
  if (deviceType === 'wii') {
    return allAssignments.some((x) => x.wiiExt != null);
  }
  if (deviceType === 'snes') {
    return allAssignments.some((x) => x.snesCnt != null);
  }
  if (deviceType === 'joybus') {
    return allAssignments.some((x) => x.joybusCnt != null);
  }
  if (deviceType === 'midiSerial' || deviceType === 'bhDrum' || deviceType === 'worldTourDrum') {
    return allAssignments.some((x) => x.midiChannel != null || x.midiProGuitar != null);
  }
  return true;
}

// The store's devices, as they go in the config
function storeDevices(state: ConfigState) {
  return Object.values(state.deviceStatus).map((status) => status.device);
}

// Takes profiles in place of the config's, keeping each mapping's and LED's live status for the profiles that
// only had them changed. editedIdx is the profile whose status is rebuilt anyway.
function replaceProfiles(state: ConfigState, profiles: proto.IProfile[], editedIdx?: number) {
  const previous = state.config.profiles ?? [];
  if (profiles === previous) {
    return;
  }
  state.config.profiles = profiles;
  profiles.forEach((profile, profileIdx) => {
    if (profile === previous[profileIdx] || profileIdx === editedIdx) {
      return;
    }
    profile.mappings?.forEach((mapping, mappingIdx) => {
      const status = state.mappingStatus[profileIdx]?.[mappingIdx];
      if (status) {
        status.mapping = mapping;
      }
    });
    profile.leds?.forEach((led, ledIdx) => {
      const status = state.ledStatus[profileIdx]?.[ledIdx];
      if (status) {
        status.led = led;
      }
    });
  });
}

export interface UnreadableConfig {
  main: Uint8Array;
  savedMain: Uint8Array;
  auxSize: number;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

export interface ConfigState {
  deviceStatus: { [id: string]: DeviceStatus };
  mappingStatus: { [id: number]: MappingStatus }[];
  ledStatus: { [id: number]: LedStatus }[];
  activationStatus: { [id: number]: ActivationStatus[] }[];
  activationListStatus: { [id: number]: ActivationListStatus }[];
  guiDevices: { [id: number]: proto.IGuiConfig };
  config: proto.IConfig;
  savedConfig: Uint8Array;
  connected: boolean;
  hung: boolean;
  // It stopped responding before its config was read, so the config here isn't the controller's.
  // A hang later on leaves a good config here, which can still be exported
  hungOnConnect: boolean;
  // Connected, but the config couldn't be read. Nothing is sent to the controller then, as the config
  // here isn't the controller's and saving it would replace the controller's
  configLoadError: 'inUse' | 'failed' | null;
  configLoadErrorMessage?: string;
  // The config was read off the controller intact, but this tool can't make sense of it (eg it's from a
  // very early build). Only then can it be replaced, as trying again gives the same bytes
  unreadableConfig: UnreadableConfig | null;
  latest: boolean;
  // The firmware is newer than the one this tool ships
  firmwareNewer: boolean;
  firmwareVersion?: string;
  firmwareBuild?: number;
  hidDevice?: HIDDevice;
  crc: number;
  // A save was skipped or cut off by the device dropping off USB, so reconnect has to send it
  pendingSave: boolean;
  waitingForReload: boolean;
  // The controller reloaded but never came back with its config interface, e.g. a profile
  // switched it into a mode like PS3 that doesn't have one
  reloadLost: boolean;
  // The controller picked over WebUSB runs firmware from before it could be configured that way
  webUsbFirmwareTooOld: boolean;
  // A controller configured over WebUSB restarted, and Android only lets it be opened again once it's picked
  // in the chooser again, which needs a tap
  webUsbReconnectNeeded: boolean;
  writing: boolean;
  polling: boolean;
  refreshingBluetooth: boolean;
  updating: boolean;
  applyingUpdate: boolean;
  // Why the last firmware update didn't take, if it didn't
  updateError?: 'notApplied' | 'noReconnect' | 'radioFirmware';
  detected: number;
  type: string;
  // How many GPIOs the device's chip has: 48 on an RP2350B, 30 otherwise (and from older firmware)
  gpioCount: number;
  updatePercentage: number;
  detectedMapping?: number;
  detectedActivation?: number;
  detectedInnerMapping?: number;
  detectedLed?: number;
  // The input found by detectInput, for the input editor to take, and what it asked for
  detectedInput?: proto.IInput;
  detectInputRequest?: DetectInputRequest;
  detecting: boolean;
  // The matrix scanner: whether it is asking the device to scan pin pairs, and the pairs it has found
  pinPairScanning: boolean;
  pinPairs: PinPairs;
  lastUpdate: number;
  writeTimeout?: NodeJS.Timeout;
  keepaliveTimeout?: KeepaliveTimer;
  currentProfile: number;
  currentProfileInstance: number;
  lastProfile: number;
  activeProfiles: number[];
  // A mode an active profile forces, held off until the tool disconnects
  deferredMode: proto.ConsoleMode | null;
  midiData: number[][];
  // When each of midiData arrived, from performance.now()
  midiTimes: number[];
  console: string;
  sendingKeepAlive: boolean;
  toolInfo?: proto.ISellerConfig;
  // toolInfo only has the name so far: connecting left the logo out, and it's still on its way
  brandingPending: boolean;
  simpleMode: boolean;
  seller: boolean;
  sellerCheck: boolean;
  loggingIn: boolean;
  loginError: string | null;
  configModified: boolean;
  bluetoothStates: proto.IBluetoothPairingState[];
  tlvEntries: proto.IBluetoothTlvEntry[];
  // Guitar Hero Arcade cabinet side the device saved for itself, written back untouched
  ghArcadeSide: number | null;
  // What a console did the last time it authenticated, as the firmware saved it
  authTrace: proto.IAuthTrace | null;
  missingStaticFirmware: boolean;
  // Content version of the controller's radio firmware area (Xbox adapter, CYW43), 0 when it's missing or
  // predates versioning. Null from firmware without the radio area, which uf2Required already covers
  radioFirmwareVersion: number | null;
  // The version this tool ships (santroller_radio.bin), null until it's loaded or if it's missing
  bundledRadioFirmwareVersion: number | null;
  // The device has to be reflashed from a UF2 once before it can update over OTA (see needsUf2BeforeOta),
  // or, with flashTooSmallForOta, every time there's an update
  uf2Required: boolean;
  // The flash chip is smaller than the firmware's layout, so the firmware refuses OTA updates. Only firmware
  // past the OTA gate reports it, which is where it matters
  flashTooSmallForOta: boolean;
  // The controller takes firmware uploads streamed as output reports (see firmwareUpdate)
  streamedFirmwareUpload: boolean;
  // The firmware takes Rpcs3ModeCommand (see switchToRpcs3Mode)
  rpcs3ModeCommand: boolean;
  // What couldn't be carried over when a Santroller 1 config was imported
  // (translation keys and params, translated when shown)
  legacyImportWarnings: LegacyWarning[];
  scanningBluetooth: boolean;
}
export interface Actions {
  scanBluetooth: () => Promise<void>;
  refreshBluetoothPairings: () => Promise<void>;
  removeBluetoothPairing: (id: number) => Promise<void>;
  forgetBluetoothHosts: () => Promise<void>;
  // Turn off a wireless controller on the USB host port or over bluetooth, by its hotplug event's sourceId
  turnOffController: (sourceId: number) => Promise<void>;
  // Switch the controller to PS3 mode now, as if RPCS3 had probed it, so RPCS3's pad settings can
  // see it. PS3 mode has no config interface, so this disconnects, until the controller is replugged
  switchToRpcs3Mode: () => Promise<void>;
  checkLogin: () => void;
  updateLabel: (config: proto.IGuiConfig, id: number) => void;
  deleteLabel: (id: number) => void;
  deleteLabels: (ids: number[]) => void;
  setLabelProfiles: (ids: number[], profiles: number[]) => void;
  setLabelShowToCustomer: (ids: number[], show: boolean) => void;
  copyLabel: (config: proto.IGuiConfig) => void;
  addLabel: () => void;
  // Names a pin in every profile, eg after what a guide wired to it
  addPinLabel: (pin: number, label: string) => void;
  addLedLabel: () => void;
  addMultiplexerLabel: () => void;
  addMatrixLabel: () => void;
  addSwitchNetworkLabel: () => void;
  addKeyboardKeyLabel: () => void;
  addCycleSlotLabel: () => void;
  setCycleSlotLabel: (deviceid: number, slot: number, label: string) => void;
  addPresetKeyLabels: (labels: { key: number; names: string[] }[], profileUid: number) => void;
  updateDevice: (device: proto.IDevice, id: string) => void;
  updateProfile: (profile: proto.IProfile, id: number) => void;
  updateProfiles: (profiles: proto.IProfile[]) => void;
  updateCycle: (id: number, state: number) => void;
  updateToggle: (id: number, state: boolean) => void;
  addProfile: () => void;
  // The profile whose LEDs run while no other profile is active. There's only ever one
  addStandbyProfile: () => void;
  addGlobalProfile: () => void;
  cloneProfile: (id: number) => void;
  deleteProfile: (id: number) => void;
  moveProfile: (from: number, to: number) => void;
  updateConfig: (config: proto.IConfig) => void;
  deleteDevice: (id: string) => void;
  connect: () => void;
  // A device picked in the WebUSB chooser (Android)
  connectWebUsb: (device: USBDevice) => Promise<void>;
  // Shows the WebUSB chooser to pick the controller again after it restarted, or takes one already picked
  reconnectWebUsb: (picked?: USBDevice) => Promise<void>;
  connectBluetooth: () => void;
  connectDevice: (device: HIDDevice, attempt?: number) => Promise<void>;
  firmwareUpdate: () => void;
  // Writes the radio firmware area this tool ships, when the controller's is missing or older
  radioFirmwareUpdate: () => Promise<void>;
  login: () => Promise<void>;
  cancelLogin: () => void;
  disconnect: () => void;
  reconnect: (device: HIDDevice) => void;
  bootloader: () => void;
  addDevice: (type: string, parentId?: string, fill?: (device: proto.IDevice) => void) => string;
  onReport: (evt: HIDInputReportEvent) => void;
  // Applies events from the device, in one store update
  applyEvents: (events: proto.IEvent[], receivedAt: number) => void;
  setActiveProfile: (id: string | null, instance?: number) => void;
  sendKeepAlive: () => void;
  refreshActiveProfiles: () => Promise<void>;
  commitConfig: () => Promise<void>;
  discardChanges: () => Promise<void>;
  // Resolves to the uploaded main config once the device has it, false if it didn't get sent. Settings that
  // only apply on save (eg the device name) are only sent when committing.
  saveConfig: (immediate?: boolean, committing?: boolean) => Promise<Uint8Array | false>;
  buildConfigBuffer: (
    shareable?: boolean,
    committing?: boolean
  ) => {
    buffer: Uint8Array;
    mainLen: number;
    auxLen: number;
  };
  buildConfig: () => { config: proto.IConfig; aux: proto.IAuxConfigBlock };
  exportConfig: () => void;
  // Saves the bytes of a config that couldn't be decoded, to send in with a bug report
  exportUnreadableConfig: () => void;
  loadConfig: (file: File | null) => void;
  // Adds some of the profiles of a config from readConfigFile (by position), and the devices they use
  addProfilesFromConfig: (file: ConfigFile, picked: number[]) => void;
  // Each file becomes a profile of its own
  importLegacyConfig: (files: File[], options?: LegacyImportOptions) => Promise<void>;
  // Imports a single device config and its branding from Santroller 1 Builder's config.bin
  importLegacySellerConfig: (tool: BuilderToolConfig, device: BuilderDeviceConfig) => Promise<void>;
  // Swaps in a whole new config, sent live but not saved to flash until committed
  replaceConfig: (
    config: proto.Config,
    aux: proto.AuxConfigBlock,
    extra?: Partial<ConfigState>
  ) => Promise<void>;
  // Back to how the firmware comes out of the box: no devices or profiles
  factoryReset: () => void;
  clearLegacyImportWarnings: () => void;
  pollInputs: (poll: boolean) => void;
  loadDefaults: (device: DeviceStatus | ProfileSlot | undefined, presetId?: string) => void;
  clearConsole: () => void;
  clearMidi: () => void;
  // Throws a Uf2BuildError if the config can't go in a UF2
  buildUf2: (pico2: boolean) => Promise<void>;
  setSellerToolName: (name: string) => void;
  // Reads the seller branding that connecting left out
  loadBranding: (
    device: HIDDevice,
    branding: PendingBranding,
    savedBranding: PendingBranding | null
  ) => void;
  setSellerToolLogo: (image: File) => Promise<void>;
  setSellerToolFavicon: (image: File) => Promise<void>;
  // The help button's link or its text. Empty takes it away
  setSellerHelp: (field: 'helpLink' | 'helpText', value: string) => Promise<void>;
  setSimpleMode: (mode: boolean) => void;
  updateCrkdDrumCalibration: (
    id: string,
    type: proto.CrkdDrumCalibrationType,
    key: keyof proto.ICrkdCalibrationData,
    val: number
  ) => void;
  detectPins: (
    activation: number | undefined,
    mapping: number | undefined,
    led: number | undefined,
    innerMapping: number | undefined,
    type: proto.PinDetectType
  ) => void;
  // Detect which input of a device (a wii extension, usb host controller etc) gets pressed or moved
  detectInput: (
    activation: number | undefined,
    mapping: number | undefined,
    led: number | undefined,
    innerMapping: number | undefined,
    request: DetectInputRequest
  ) => void;
  testLed: (profileIdx: number, ledId?: number, durationMs?: number) => Promise<void>;
  // Start the device scanning these pins for pairs that connect, or with null stop it
  scanPinPairs: (pins: number[] | null) => Promise<void>;
  clearPinPairs: () => void;
}

export { isPinnedProfile, profileInsertIndex };

// Adds standby lighting or the global profile at newIdx, which has no rules, and opens it
function insertPinnedProfile(
  state: ConfigState,
  newIdx: number,
  opts: Pick<proto.IProfileOpts, 'name' | 'standbyLighting' | 'globalProfile'>
) {
  const profiles = [...(state.config.profiles || [])];
  profiles.splice(newIdx, 0, {
    opts: {
      faceButtonMappingMode: proto.FaceButtonMappingMode.LegendBased,
      deviceToEmulate: proto.SubType.Gamepad,
      deviceSlotIdVersion: SLOT_ID_VERSION_LATEST,
      uid: Math.max(0, ...(state.config.profiles?.map((x) => x.opts.uid) || [])) + 1,
      ...opts,
    },
    assignments: [],
    mappings: [],
    leds: [],
  });
  state.config = { ...state.config, profiles };
  if (state.lastProfile >= newIdx) {
    state.lastProfile += 1;
  }
  state.currentProfile = newIdx;
  state.mappingStatus.splice(newIdx, 0, []);
  state.activationStatus.splice(newIdx, 0, {});
  state.activationListStatus.splice(newIdx, 0, {});
  state.ledStatus.splice(newIdx, 0, []);
}

// Version 2 profiles are moved to the latest slot numbering without asking, as it only splits MIDI
// slots on different channels or devices. Returns whether that moved any inputs, so the config needs
// saving before the firmware reads the same slots. Otherwise the numberings agree, and only the
// version changes.
function migrateVersion2SlotIds(config: proto.IConfig): boolean {
  let changed = false;
  config.profiles = config.profiles?.map((profile) => {
    if (profile.opts?.deviceSlotIdVersion !== 2) {
      return profile;
    }
    const migrated = migrateSlotIds(profile);
    const withoutVersion = (x: proto.IProfile) =>
      JSON.stringify({ ...x, opts: { ...x.opts, deviceSlotIdVersion: null } });
    changed ||= withoutVersion(migrated) !== withoutVersion(profile);
    return migrated;
  });
  return changed;
}

// Brings a config from an older configurator up to date. Returns whether that changed anything that
// needs saving.
function repairConfig(config: proto.Config, aux: proto.AuxConfigBlock): boolean {
  // first, as the fix-ups below go by subtype
  const migratedSubtypes = migrateConfigSubtypes(config);
  migrateAuxSubtypes(aux);
  const splitTargets = splitExtraTargets(config);
  const migratedSlotIds = migrateVersion2SlotIds(config);
  // The firmware doesn't care where it is, so this isn't a change that needs saving
  config.profiles = [
    ...(config.profiles ?? []).filter((x) => !isPinnedProfile(x)),
    ...(config.profiles ?? []).filter((x) => x.opts?.standbyLighting),
    ...(config.profiles ?? []).filter((x) => x.opts?.globalProfile && !x.opts?.standbyLighting),
  ];
  const centeredTilt = centerTilt(config);
  const fixedDeadzones = fixAbsoluteTriggerDeadzones(config);
  const migratedTriggers = migrateMappingTriggers(config);
  const migratedLedPatterns = migrateLedPatterns(config);
  const migratedStarPower = migrateSelectToDpadLeft(config);
  // after the triggers, which it starts the velocity ranges at
  const migratedVelocityFloors = migrateMidiVelocityFloors(config);
  config.profiles?.forEach((profile) => {
    profile.assignments?.forEach((list) => {
      list.assignments?.forEach((assignment) => {
        // buildConfig numbers the slots again from the assignments, so editing never sees a stale id
        assignment.slotId = null;
        if (assignment.consoleType) {
          if (
            assignment.consoleType.xinputOnWindows === undefined ||
            assignment.consoleType.xinputOnWindows === null
          ) {
            assignment.consoleType.xinputOnWindows = profile.opts?.xinputOnWindows ?? true;
          }
          if (
            assignment.consoleType.ps4OrPs5Mode === undefined ||
            assignment.consoleType.ps4OrPs5Mode === null
          ) {
            assignment.consoleType.ps4OrPs5Mode = profile.opts?.ps4OrPs5Mode ?? false;
            assignment.consoleType.ps4OrPs5Auto ??= profile.opts?.ps4OrPs5Auto ?? false;
          }
        }
      });
    });
  });
  return (
    migratedSubtypes ||
    splitTargets ||
    centeredTilt ||
    fixedDeadzones ||
    migratedSlotIds ||
    migratedTriggers ||
    migratedLedPatterns ||
    migratedStarPower ||
    migratedVelocityFloors
  );
}

export type ConfigFile = { config: proto.Config; aux: proto.AuxConfigBlock };

// Reads a config saved by exportConfig. Throws when it isn't one.
export async function readConfigFile(file: File): Promise<ConfigFile> {
  const data = JSON.parse(await file.text());
  if (!data?.config || typeof data.config !== 'object') {
    throw new Error('Not an exported config');
  }
  const config = proto.Config.fromObject(data.config);
  const aux = proto.AuxConfigBlock.fromObject(data.aux ?? {});
  repairConfig(config, aux);
  return { config, aux };
}

function InitState(config: proto.Config, aux: proto.AuxConfigBlock): ConfigState {
  // so the repaired config can be saved
  const configModified = repairConfig(config, aux);
  const deviceStatus: Record<string, DeviceStatus> = {};
  for (const x of config.devices || []) {
    const parentIdStr = x.deviceid.toString();
    // Every other field is the device's type, besides its gate
    const typeName = Object.keys(x).find((k) => !NON_KIND_DEVICE_FIELDS.has(k)) as
      DeviceType | undefined;
    // A device whose type this tool doesn't know (e.g. saved by an older build) can't be shown or
    // edited, and the firmware can't build it either, so drop it rather than saving it back
    if (!typeName || !isDeviceKind(typeName)) {
      console.warn('Dropping device with unknown type', x);
      continue;
    }
    deviceStatus[parentIdStr] = new DeviceStatus(parentIdStr, typeName, x);

    if (x.peripheral?.devices?.length) {
      for (const sub of x.peripheral.devices) {
        const subIdStr = sub.deviceid.toString();
        const subTypeName = Object.keys(sub).find((k) => !NON_KIND_DEVICE_FIELDS.has(k)) as
          DeviceType | undefined;
        if (!subTypeName || !isDeviceKind(subTypeName)) {
          console.warn('Dropping peripheral device with unknown type', sub);
          continue;
        }
        deviceStatus[subIdStr] = new DeviceStatus(subIdStr, subTypeName, sub, parentIdStr);
      }
    }
  }
  const mappingStatus = config.profiles!.map((profile) =>
    Object.fromEntries(profile.mappings!.map((x, i) => [i, new MappingStatus(i, x)]))
  );
  const activationStatus = config.profiles!.map((profile) =>
    Object.fromEntries(
      profile.assignments!.map((x, listIdx) => [
        listIdx,
        x.assignments!.map((x, i) => new ActivationStatus(i, x)),
      ])
    )
  );
  const activationListStatus = config.profiles!.map((profile) =>
    Object.fromEntries(
      profile.assignments!.map((_, listIdx) => [listIdx, new ActivationListStatus(listIdx)])
    )
  );
  const ledStatus = config.profiles!.map((profile) =>
    Object.fromEntries(profile.leds.map((x, i) => [i, new LedStatus(i, x)]))
  );
  const guiDevices = Object.fromEntries(
    config.guiConfig
      .filter(
        (x) =>
          x.config === 'label' ||
          x.config === 'ledLabel' ||
          x.config === 'matrixLabel' ||
          x.config === 'multiplexerLabel' ||
          x.config === 'switchNetworkLabel' ||
          x.config === 'keyboardKeyLabel' ||
          x.config === 'cycleSlotLabel'
      )
      .map((x) => [x.deviceid, x])
  );
  aux.states.forEach((x) => (deviceStatus[x.id].cycleState = x.state));
  const seller = config.guiConfig.find((x) => x.config === 'seller')?.seller || undefined;
  // Read without its branding, which follows once the tool is up (loadBranding)
  const brandingPending = !seller && !!config.brandingSummary;
  const toolInfo: proto.ISellerConfig | undefined =
    seller ??
    (config.brandingSummary
      ? { name: config.brandingSummary.name, logo: new Uint8Array() }
      : undefined);
  document.title = toolInfo?.name || 'Santroller';
  return {
    deviceStatus,
    mappingStatus,
    activationStatus,
    activationListStatus,
    ledStatus,
    config,
    savedConfig: encodeMainConfig(config),
    updatePercentage: 0,
    configModified,
    waitingForReload: false,
    reloadLost: false,
    webUsbFirmwareTooOld: false,
    webUsbReconnectNeeded: false,
    updating: false,
    applyingUpdate: false,
    connected: false,
    hung: false,
    hungOnConnect: false,
    configLoadError: null,
    unreadableConfig: null,
    detecting: false,
    pinPairScanning: false,
    pinPairs: {},
    seller: false,
    sellerCheck: false,
    loggingIn: false,
    loginError: null,
    latest: true,
    firmwareNewer: false,
    detected: -1,
    crc: 0,
    pendingSave: false,
    lastUpdate: 0,
    writing: false,
    polling: false,
    currentProfile: 0,
    currentProfileInstance: 0,
    lastProfile: 0,
    activeProfiles: [],
    deferredMode: null,
    midiData: [],
    midiTimes: [],
    guiDevices,
    console: '',
    type: '',
    gpioCount: 30,
    sendingKeepAlive: false,
    refreshingBluetooth: false,
    toolInfo,
    brandingPending,
    simpleMode: !!toolInfo && !localStorage.getItem('auth'),
    bluetoothStates: aux.bluetoothStates ?? [],
    tlvEntries: aux.tlvEntries ?? [],
    ghArcadeSide: aux.ghArcadeSide ?? null,
    authTrace: aux.authTrace ?? null,
    missingStaticFirmware: false,
    radioFirmwareVersion: null,
    bundledRadioFirmwareVersion: null,
    uf2Required: false,
    flashTooSmallForOta: false,
    streamedFirmwareUpload: false,
    rpcs3ModeCommand: false,
    legacyImportWarnings: [],
    scanningBluetooth: false,
  };
}

export const initialConfig = InitState(
  proto.Config.create({
    devices: [],
    profiles: [],
    xboxOneLegacyAdapter: true,
  }),
  proto.AuxConfigBlock.create({
    states: [],
    bluetoothStates: [],
    tlvEntries: [],
  })
);

// Name the keys a preset sends after what they play, in the profile the preset was loaded into,
// leaving keys that already have a label there alone
function addPresetKeyLabels(
  guiDevices: { [id: number]: proto.IGuiConfig },
  labels: { key: number; names: string[] }[],
  profileUid: number
) {
  for (const { key, names } of labels) {
    if (
      Object.values(guiDevices).some(
        (x) => x.keyboardKeyLabel?.key === key && labelInProfile(x, profileUid)
      )
    ) {
      continue;
    }
    const id = getNextLabelId(guiDevices);
    guiDevices[id] = {
      deviceid: id,
      profiles: [profileUid],
      keyboardKeyLabel: {
        label: names.map((name) => i18next.t(name)).join(' / '),
        key,
        showToCustomer: true,
      },
    };
  }
}

function createDefault(type: string, id: string, parentId?: string) {
  if (!isDeviceKind(type)) {
    throw new Error(`Unknown device type: ${type}`);
  }
  return new DeviceStatus(
    id,
    type as DeviceType,
    createDeviceConfig(type, parseInt(id, 10)),
    parentId
  );
}
const magic = 0xd2f1e365;

// Starts a pin or input detect, for the input at those indices to take the result of
async function startDetect(
  get: () => ConfigState & Actions,
  set: (fn: (state: ConfigState & Actions) => void) => void,
  activation: number | undefined,
  mapping: number | undefined,
  led: number | undefined,
  innerMapping: number | undefined,
  request: DetectInputRequest | undefined,
  command: proto.ICommand
) {
  const dev = get().hidDevice;
  if (!dev) {
    return;
  }
  set((state) => {
    state.detected = -1;
    state.detectedInput = undefined;
    state.detectInputRequest = request;
    state.detecting = true;
    state.detectedLed = led;
    state.detectedMapping = mapping;
    state.detectedActivation = activation;
    state.detectedInnerMapping = innerMapping;
  });
  clearTimeout(detectTimer);
  detectTimer = setTimeout(() => {
    set((state) => {
      state.detecting = false;
    });
  }, DETECT_TIMEOUT_MS);
  const infoBuffer = proto.Command.encode(proto.Command.create(command)).ldelim().finish();
  const outBuffer = new ArrayBuffer(63);
  new Uint8Array(outBuffer).set(infoBuffer);
  await dev.sendFeatureReport(proto.ReportId.ReportIdCommand, outBuffer);
}

const configStore = create<ConfigState & Actions>()(
  immer((set, get) => ({
    ...initialConfig,
    checkLogin: async () => {
      const auth = localStorage.getItem('auth');
      if (!auth) {
        return;
      }
      try {
        let authJson = JSON.parse(auth) as StoredAuth;
        if (!authJson?.access_token) {
          localStorage.removeItem('auth');
          set((state) => {
            state.sellerCheck = true;
            state.seller = false;
          });
          return;
        }
        if (Date.now() > authJson.expires_at) {
          if (!authJson.refresh_token) {
            localStorage.removeItem('auth');
            set((state) => {
              state.sellerCheck = true;
              state.seller = false;
            });
            return;
          }
          authJson = await refreshGithubToken(authJson.refresh_token);
          localStorage.setItem('auth', JSON.stringify(authJson));
        }
        const hasAccess = await checkGithubAccess(authJson.access_token);
        set((state) => {
          state.sellerCheck = true;
          state.seller = hasAccess;
          state.loginError = null;
          if (hasAccess) {
            state.simpleMode = false;
          }
        });
      } catch (e) {
        console.error('Failed to verify commercial login', e);
        set((state) => {
          state.sellerCheck = true;
          state.seller = false;
          state.loginError = e instanceof Error ? e.message : String(e);
        });
      }
    },
    login: async () => {
      set((state) => {
        state.loginError = null;
      });
      if (isDesktopApp()) {
        set((state) => {
          state.loggingIn = true;
        });
        try {
          const tokens = await loginWithGithubDesktop();
          localStorage.setItem('auth', JSON.stringify(tokens));
          await get().checkLogin();
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          if (message !== 'cancelled') {
            console.error('GitHub login failed', e);
            set((state) => {
              state.loginError = message;
            });
          }
        } finally {
          set((state) => {
            state.loggingIn = false;
          });
        }
        return;
      }
      const login = {
        state: encodeBase64Url(crypto.getRandomValues(new Uint8Array(32))),
        code_challenge: encodeBase64Url(crypto.getRandomValues(new Uint8Array(32))),
      };
      localStorage.setItem('login', JSON.stringify(login));
      const url = new URL(`${AUTH_WORKER_BASE}/github-auth-endpoint`);
      url.searchParams.set('state', login.state);
      url.searchParams.set('code_challenge', await sha256Base64Url(login.code_challenge));
      url.searchParams.set('code_challenge_method', 'S256');
      window.location.href = url.href;
    },
    cancelLogin: () => {
      void cancelDesktopGithubLogin();
      set((state) => {
        state.loggingIn = false;
      });
    },
    setSimpleMode: (mode: boolean) => {
      set((state) => {
        state.simpleMode = mode;
      });
    },
    commitConfig: async () => {
      const state = get();
      if (state.writeTimeout) {
        clearTimeout(state.writeTimeout);
        state.writeTimeout = undefined;
      }
      // A save still sending its chunks has to finish first, or this one would be skipped and the
      // device told to keep whatever it had
      const waitUntil = Date.now() + 5000;
      while (get().writing && Date.now() < waitUntil) {
        await delay(50);
      }
      const device = get().hidDevice;
      if (!device) {
        throw new Error('Cannot save configuration without a connected device');
      }
      const savedConfig = await get().saveConfig(true, true);
      if (savedConfig === false) {
        throw new Error('Config did not reach the device, not saving it');
      }
      const infoBuffer2 = proto.Command.encode(
        proto.Command.create({
          save: proto.SaveCommand.create({}),
        })
      )
        .ldelim()
        .finish();
      const outBuffer2 = new ArrayBuffer(63);
      new Uint8Array(outBuffer2).set(infoBuffer2);
      await device.sendFeatureReport(proto.ReportId.ReportIdCommand, outBuffer2);
      set((state) => {
        state.savedConfig = savedConfig;
      });
      get().buildConfig();
    },
    discardChanges: async () => {
      const state = get();
      if (!state.hidDevice || !state.connected) {
        return;
      }
      if (state.writeTimeout) {
        clearTimeout(state.writeTimeout);
        state.writeTimeout = undefined;
      }
      // A save still sending its chunks would land after the revert and bring the edits back
      const waitUntil = Date.now() + 5000;
      while (get().writing && Date.now() < waitUntil) {
        await delay(50);
      }
      const { data, info } = await fetchConfigDataWithRetry(state.hidDevice, true);
      const config = proto.Config.decode(data, info.mainSize);
      const aux = proto.AuxConfigBlock.decode(data.slice(info.mainSize), info.auxSize);
      const fresh = InitState(config, aux);
      set(
        (old) => ({
          ...old,
          // Only what comes from the config, the connection and firmware state stay as they are
          deviceStatus: fresh.deviceStatus,
          mappingStatus: fresh.mappingStatus,
          activationStatus: fresh.activationStatus,
          activationListStatus: fresh.activationListStatus,
          ledStatus: fresh.ledStatus,
          guiDevices: fresh.guiDevices,
          toolInfo: fresh.toolInfo,
          brandingPending: fresh.brandingPending,
          ghArcadeSide: fresh.ghArcadeSide,
          authTrace: fresh.authTrace,
          config,
          savedConfig: data.slice(0, info.mainSize),
          // A profile added since the last save is gone now
          currentProfile:
            old.currentProfile < (config.profiles?.length ?? 0) ? old.currentProfile : 0,
          currentProfileInstance:
            old.currentProfile < (config.profiles?.length ?? 0) ? old.currentProfileInstance : 0,
        }),
        true
      );
      // The live config on the device still has the edits, so send it the saved one
      await get().saveConfig(true);
      await get().setActiveProfile(get().currentProfile.toString(), get().currentProfileInstance);
      set((state) => {
        state.configModified = false;
      });
    },
    loadBranding: (
      device: HIDDevice,
      branding: PendingBranding,
      savedBranding: PendingBranding | null
    ) => {
      const load = (async () => {
        try {
          const entry = await fetchBranding(device, false, branding);
          // The saved config's branding is only read too if it's different
          let savedEntry: Uint8Array | null = null;
          if (savedBranding) {
            savedEntry =
              savedBranding.crc === branding.crc
                ? entry
                : await fetchBranding(device, true, savedBranding);
          }
          const seller = decodeSellerEntry(entry);
          set((state) => {
            if (state.hidDevice !== device || !state.brandingPending) {
              return;
            }
            state.brandingPending = false;
            state.toolInfo = seller;
            document.title = seller?.name || 'Santroller';
            if (savedEntry) {
              // As it was written: the branding is the end of the main config
              const full = new Uint8Array(state.savedConfig.length + savedEntry.length);
              full.set(state.savedConfig);
              full.set(savedEntry, state.savedConfig.length);
              state.savedConfig = full;
            }
          });
        } catch (e) {
          // Without it the config can't be sent back (it would go without its branding), so
          // saving stays off until the tool reconnects
          console.error('Failed to read the seller branding', e);
        }
      })();
      brandingLoad = load;
      load.finally(() => {
        if (brandingLoad === load) {
          brandingLoad = null;
        }
      });
    },
    setSellerToolName: async (name: string) => {
      await waitForBranding();
      const image = new Uint8Array(await (await fetch('/icons/logo.png')).arrayBuffer());
      set((state) => {
        if (!state.toolInfo) {
          state.toolInfo = { name, logo: image };
        }
        state.toolInfo = { ...state.toolInfo, name };
      });
      get().saveConfig();
    },
    setSellerToolLogo: async (image: File) => {
      await waitForBranding();
      const logo = await resizeSellerLogo(image);
      set((state) => {
        if (!state.toolInfo) {
          state.toolInfo = {
            name: i18next.t('commercial.defaultToolName'),
            logo: new Uint8Array(),
          };
        }
        state.toolInfo = { ...state.toolInfo, logo };
      });
      get().saveConfig();
    },
    setSellerToolFavicon: async (image: File) => {
      await waitForBranding();
      const favicon = await resizeSellerFavicon(image);
      set((state) => {
        state.toolInfo = {
          name: i18next.t('commercial.defaultToolName'),
          logo: new Uint8Array(),
          ...state.toolInfo,
          favicon,
        };
      });
      get().saveConfig();
    },
    setSellerHelp: async (field: 'helpLink' | 'helpText', value: string) => {
      await waitForBranding();
      if ((get().toolInfo?.[field] ?? '') === value) {
        return;
      }
      set((state) => {
        state.toolInfo = {
          name: i18next.t('commercial.defaultToolName'),
          logo: new Uint8Array(),
          ...state.toolInfo,
          [field]: value || undefined,
        };
      });
      get().saveConfig();
    },
    updateLabel: (label: proto.IGuiConfig, id: number) => {
      set((state) => {
        // Merged, so editors that only send their own label's fields keep the profiles it's in
        state.guiDevices[id] = { ...state.guiDevices[id], ...label };
      });
      get().saveConfig();
    },
    deleteLabel: (id: number) => {
      set((state) => {
        state.guiDevices = Object.fromEntries(
          Object.entries(state.guiDevices).filter((x) => x[0] !== id.toString())
        );
      });
      get().saveConfig();
    },

    deleteLabels: (ids: number[]) => {
      set((state) => {
        for (const id of ids) {
          delete state.guiDevices[id];
        }
      });
      get().saveConfig();
    },
    setLabelProfiles: (ids: number[], profiles: number[]) => {
      set((state) => {
        for (const id of ids) {
          if (state.guiDevices[id]) {
            state.guiDevices[id] = { ...state.guiDevices[id], profiles };
          }
        }
      });
      get().saveConfig();
    },

    setLabelShowToCustomer: (ids: number[], show: boolean) => {
      set((state) => {
        for (const id of ids) {
          const label = state.guiDevices[id];
          const kind = label && getLabelKind(label);
          if (kind) {
            state.guiDevices[id] = { ...label, [kind]: { ...label[kind], showToCustomer: show } };
          }
        }
      });
      get().saveConfig();
    },

    copyLabel: (label: proto.IGuiConfig) => {
      set((state) => {
        let id = 0;
        if (Object.keys(state.guiDevices).length) {
          id = Math.max(...Object.values(state.guiDevices).map((x) => x.deviceid)) + 1;
        }
        state.guiDevices[id] = {
          ...label,
          deviceid: id,
        };
      });
      get().saveConfig();
    },

    addLabel: () => {
      set((state) => {
        const id = getNextLabelId(state.guiDevices);
        state.guiDevices[id] = createLabelConfig('label', id);
      });
      get().saveConfig();
    },
    addPinLabel: (pin: number, label: string) => {
      set((state) => {
        const id = getNextLabelId(state.guiDevices);
        state.guiDevices[id] = {
          deviceid: id,
          profiles: [],
          label: { label, pin, showToCustomer: true },
        };
      });
      get().saveConfig();
    },
    addLedLabel: () => {
      set((state) => {
        const id = getNextLabelId(state.guiDevices);
        state.guiDevices[id] = createLabelConfig('ledLabel', id);
      });
      get().saveConfig();
    },
    addMultiplexerLabel: () => {
      set((state) => {
        const id = getNextLabelId(state.guiDevices);
        state.guiDevices[id] = createLabelConfig('multiplexerLabel', id);
      });
      get().saveConfig();
    },
    addMatrixLabel: () => {
      set((state) => {
        const id = getNextLabelId(state.guiDevices);
        state.guiDevices[id] = createLabelConfig('matrixLabel', id);
      });
      get().saveConfig();
    },
    addSwitchNetworkLabel: () => {
      set((state) => {
        const id = getNextLabelId(state.guiDevices);
        state.guiDevices[id] = createLabelConfig('switchNetworkLabel', id);
      });
      get().saveConfig();
    },
    setCycleSlotLabel: (deviceid, slot, label) => {
      set((state) => {
        const existing = Object.values(state.guiDevices).find(
          (x) => x.cycleSlotLabel?.deviceid === deviceid && x.cycleSlotLabel?.slot === slot
        );
        if (existing) {
          if (label) {
            existing.cycleSlotLabel!.label = label;
          } else {
            delete state.guiDevices[existing.deviceid];
          }
        } else if (label) {
          const id = getNextLabelId(state.guiDevices);
          state.guiDevices[id] = {
            deviceid: id,
            cycleSlotLabel: { label, deviceid, slot, showToCustomer: true },
          };
        }
      });
      get().saveConfig();
    },
    addCycleSlotLabel: () => {
      set((state) => {
        const id = getNextLabelId(state.guiDevices);
        state.guiDevices[id] = createLabelConfig('cycleSlotLabel', id);
      });
      get().saveConfig();
    },
    addKeyboardKeyLabel: () => {
      set((state) => {
        const id = getNextLabelId(state.guiDevices);
        state.guiDevices[id] = createLabelConfig('keyboardKeyLabel', id);
      });
      get().saveConfig();
    },
    addPresetKeyLabels: (labels, profileUid) => {
      set((state) => {
        addPresetKeyLabels(state.guiDevices, labels, profileUid);
      });
      get().saveConfig();
    },
    updateCrkdDrumCalibration: async (id, type, key, val) => {
      set((state) => {
        state.deviceStatus[id].crkdDrumCalibration = {
          ...state.deviceStatus[id].crkdDrumCalibration,
          [type]: { ...state.deviceStatus[id].crkdDrumCalibration[type], [key]: val },
        };
      });
      const state = get();
      const infoBuffer2 = proto.Command.encode(
        proto.Command.create({
          crkdDrum: proto.CrkdCalibrationUpdateCommand.create({
            id: parseInt(id, 10),
            type,
            axisType:
              proto.CrkdDrumAxisType[
                `Crkd${key.charAt(0).toUpperCase() + key.slice(1)}` as keyof typeof proto.CrkdDrumAxisType
              ],
            val,
          }),
        })
      )
        .ldelim()
        .finish();
      const outBuffer2 = new ArrayBuffer(63);
      new Uint8Array(outBuffer2).set(infoBuffer2);
      await state.hidDevice?.sendFeatureReport(proto.ReportId.ReportIdCommand, outBuffer2);
    },
    clearConsole: () => {
      set((state) => {
        state.console = '';
      });
    },
    clearMidi: () => {
      set((state) => {
        state.midiData = [];
        state.midiTimes = [];
      });
    },
    updateDevice: (device: proto.IDevice, id: string) => {
      set((state) => {
        // Device editors only pass their own settings, so the gate is kept unless it's set (or null to remove it)
        const gate = device.gate === undefined ? state.deviceStatus[id].device.gate : device.gate;
        // Same for syncing calibration, which is on the card around every editor
        const previous = state.deviceStatus[id].device;
        const syncCalibration =
          device.syncCalibration === undefined ? previous.syncCalibration : device.syncCalibration;
        state.deviceStatus[id].device = {
          ...device,
          ...(gate !== undefined && { gate }),
          ...(syncCalibration != null && { syncCalibration }),
        };
        // Mappings on its inputs may have been calibrated differently until now
        if (syncCalibration && !previous.syncCalibration) {
          replaceProfiles(
            state,
            unifyCalibrations(storeDevices(state), state.config.profiles ?? [], parseInt(id, 10))
          );
        }
      });
      get().saveConfig();
    },
    updateCycle: (id: number, val: number) => {
      set((state) => {
        state.deviceStatus[id].cycleState = val;
      });
      get().saveConfig();
    },
    updateToggle: (id: number, val: boolean) => {
      set((state) => {
        state.deviceStatus[id].toggleState = val;
      });
      get().saveConfig();
    },
    setActiveProfile: async (id: string | null, instance: number = 0) => {
      if (id === 'add') {
        return;
      }
      const newProfile = parseInt(id ?? '0', 10);
      set((state) => {
        state.lastProfile = state.currentProfile;
        state.currentProfile = newProfile;
        state.currentProfileInstance = instance;
        if (state.mappingStatus[newProfile]) {
          for (const m of Object.values(state.mappingStatus[newProfile])) {
            m.state = 0;
            m.stateRaw = 0;
          }
        }
        if (state.ledStatus[newProfile]) {
          for (const l of Object.values(state.ledStatus[newProfile])) {
            l.state = 0;
            l.stateRaw = 0;
          }
        }
        if (state.activationStatus[newProfile]) {
          for (const group of Object.values(state.activationStatus[newProfile])) {
            for (const a of group) {
              a.state = false;
              a.stateRaw = 0;
            }
          }
        }
        if (state.activationListStatus[newProfile]) {
          for (const al of Object.values(state.activationListStatus[newProfile])) {
            al.state = false;
          }
        }
      });
      const state = get();
      // With no profiles left (eg after a factory reset) there's nothing for the device to poll
      const profile = state.config.profiles?.[newProfile];
      if (!profile) {
        return;
      }
      const infoBuffer2 = proto.Command.encode(
        proto.Command.create({
          setProfile: proto.SetProfileCommand.create({
            profileId: profile.opts.uid,
            instanceId: instance,
          }),
        })
      )
        .ldelim()
        .finish();
      const outBuffer2 = new ArrayBuffer(63);
      new Uint8Array(outBuffer2).set(infoBuffer2);
      await state.hidDevice?.sendFeatureReport(proto.ReportId.ReportIdCommand, outBuffer2);
    },
    updateProfile: (edited: proto.IProfile, id: number) => {
      set((state) => {
        // Slot ids can change with the assignments, so keep the inputs on the same slots
        const profile = remapEditedSlotIds(state.config.profiles![id], edited);
        if (
          state.config.profiles![id].opts.faceButtonMappingMode !==
          profile.opts.faceButtonMappingMode
        ) {
          profile.mappings = profile.mappings?.map(fixInput);
        }
        profile.mappings = remapMappingsForSubType(
          state.config.profiles![id].opts.deviceToEmulate,
          profile
        );
        const before = state.config.profiles![id];
        state.config = {
          ...state.config,
          profiles: [
            ...state.config.profiles!.map((prevProfile, prevIndex) =>
              prevIndex === id ? profile : prevProfile
            ),
          ],
        };
        state.detected = -1;
        state.detectedInput = undefined;
        // Calibrating a mapping on a device that syncs calibration calibrates every other mapping on that input
        replaceProfiles(
          state,
          syncEditedCalibrations(storeDevices(state), before, state.config.profiles!, id),
          id
        );
        state.mappingStatus[id] = Object.fromEntries(
          state.config.profiles![id].mappings!.map((x, i) => [i, new MappingStatus(i, x)])
        );
        state.activationStatus[id] = Object.fromEntries(
          profile.assignments!.map((x, listIdx) => [
            listIdx,
            x.assignments!.map((x, i) => new ActivationStatus(i, x!)),
          ])
        );
        state.activationListStatus[id] = Object.fromEntries(
          profile.assignments!.map((_, listIdx) => [listIdx, new ActivationListStatus(listIdx)])
        );
        state.ledStatus[id] = Object.fromEntries(
          state.config.profiles![id].leds!.map((x, i) => [i, new LedStatus(i, x)])
        );
      });
      get().saveConfig();
    },
    updateProfiles: (profiles: proto.IProfile[]) => {
      set((state) => {
        profiles.forEach((edited, id) => {
          const profile = state.config.profiles![id]
            ? remapEditedSlotIds(state.config.profiles![id], edited)
            : edited;
          if (
            state.config.profiles![id].opts.faceButtonMappingMode !==
            profile.opts.faceButtonMappingMode
          ) {
            profile.mappings = profile.mappings?.map(fixInput);
          }
          profile.mappings = remapMappingsForSubType(
            state.config.profiles![id]?.opts.deviceToEmulate,
            profile
          );
          const before = state.config.profiles![id];
          state.config = {
            ...state.config,
            profiles: [
              ...state.config.profiles!.map((prevProfile, prevIndex) =>
                prevIndex === id ? profile : prevProfile
              ),
            ],
          };
          state.detected = -1;
          state.detectedInput = undefined;
          // Calibrating a mapping on a device that syncs calibration calibrates every other mapping on that input
          replaceProfiles(
            state,
            syncEditedCalibrations(storeDevices(state), before, state.config.profiles!, id),
            id
          );
          state.mappingStatus[id] = Object.fromEntries(
            state.config.profiles![id].mappings!.map((x, i) => [i, new MappingStatus(i, x)])
          );
          state.activationStatus[id] = Object.fromEntries(
            profile.assignments!.map((x, listIdx) => [
              listIdx,
              x.assignments!.map((x, i) => new ActivationStatus(i, x!)),
            ])
          );
          state.activationListStatus[id] = Object.fromEntries(
            profile.assignments!.map((_, listIdx) => [listIdx, new ActivationListStatus(listIdx)])
          );
          state.ledStatus[id] = Object.fromEntries(
            state.config.profiles![id].leds!.map((x, i) => [i, new LedStatus(i, x)])
          );
        });
      });
      get().saveConfig();
    },
    deleteProfile: (id: number) => {
      set((state) => {
        if (!state.config.profiles?.[id]) {
          return;
        }
        if (state.currentProfile === id) {
          state.currentProfile = Math.max(id - 1, 0);
        }
        // uids get reused, so the profile's labels can't be left for whatever gets its uid next.
        // Labels only in this profile go with it.
        const uid = state.config.profiles[id].opts.uid;
        for (const [labelId, label] of Object.entries(state.guiDevices)) {
          if (!label.profiles?.includes(uid)) {
            continue;
          }
          const profiles = label.profiles.filter((x) => x !== uid);
          if (profiles.length) {
            state.guiDevices[Number(labelId)] = { ...label, profiles };
          } else {
            delete state.guiDevices[Number(labelId)];
          }
        }
        state.config = {
          ...state.config,
          profiles: state.config.profiles?.filter((_, i) => i !== id),
        };
        state.mappingStatus = state.config.profiles!.map((profile) =>
          Object.fromEntries(profile.mappings!.map((x, i) => [i, new MappingStatus(i, x)]))
        );

        state.activationStatus = state.config.profiles!.map((profile) =>
          Object.fromEntries(
            profile.assignments!.map((x, listIdx) => [
              listIdx,
              x.assignments!.map((x, i) => new ActivationStatus(i, x!)),
            ])
          )
        );
        state.activationListStatus = state.config.profiles!.map((profile) =>
          Object.fromEntries(
            profile.assignments!.map((_, listIdx) => [listIdx, new ActivationListStatus(listIdx)])
          )
        );
        state.ledStatus = state.config.profiles!.map((profile) =>
          Object.fromEntries(profile.leds!.map((x, i) => [i, new LedStatus(i, x)]))
        );
      });
      get().saveConfig();
    },
    moveProfile: (from: number, to: number) => {
      set((state) => {
        const profiles = state.config.profiles;
        if (!profiles || from === to || !profiles[from] || !profiles[to]) {
          return;
        }
        // Standby lighting and the global profile stay at the bottom
        if (isPinnedProfile(profiles[from]) || isPinnedProfile(profiles[to])) {
          return;
        }
        // Profiles are tried in order, so this changes which one wins when several match
        const move = <T>(list: T[]) => {
          const next = [...list];
          next.splice(to, 0, ...next.splice(from, 1));
          return next;
        };
        // Index after the move of whatever was at idx before it
        const remap = (idx: number) => {
          if (idx === from) {
            return to;
          }
          if (from < idx && idx <= to) {
            return idx - 1;
          }
          if (to <= idx && idx < from) {
            return idx + 1;
          }
          return idx;
        };
        state.config = { ...state.config, profiles: move(profiles) };
        state.mappingStatus = move(state.mappingStatus);
        state.activationStatus = move(state.activationStatus);
        state.activationListStatus = move(state.activationListStatus);
        state.ledStatus = move(state.ledStatus);
        state.currentProfile = remap(state.currentProfile);
        state.lastProfile = remap(state.lastProfile);
      });
      get().saveConfig();
    },
    sendKeepAlive: async () => {
      const state = get();
      const dev = state.hidDevice;
      if (!dev || state.sendingKeepAlive || state.writing || state.updating) {
        return;
      }
      // only ever have a single keep alive in flight at once, and ignore additional requests while one is in flight
      set((state) => {
        state.sendingKeepAlive = true;
      });
      const keepalive = dev.sendFeatureReport(
        proto.ReportId.ReportIdKeepalive,
        new Uint8Array([0])
      );
      try {
        await withHidTimeout(keepalive, 'keepalive acknowledgement');
        // The controller can stop answering for a while (e.g. the PC slept) and then come back,
        // and it may have switched profiles in the meantime
        if (get().hung) {
          set((state) => {
            state.hung = false;
          });
          void get().refreshActiveProfiles();
        }
      } catch (e) {
        const updating = get().updating;
        if (!updating) {
          console.error('Failed to send keep alive', e);
        }
        if (e instanceof HidResponseTimeoutError && !updating) {
          set((state) => {
            state.hung = true;
          });
        }
      }
      // A keepalive that timed out is still in flight, so let it finish (within reason) before sending another
      await Promise.race([keepalive.catch(() => {}), delay(HID_RESPONSE_TIMEOUT_MS)]);
      set((state) => {
        state.sendingKeepAlive = false;
      });
    },
    detectPins: async (
      activation: number | undefined,
      mapping: number | undefined,
      led: number | undefined,
      innerMapping: number | undefined,
      type: proto.PinDetectType
    ) => {
      await startDetect(get, set, activation, mapping, led, innerMapping, undefined, {
        detectPin: proto.DetectPinCommand.create({ detectType: type }),
      });
    },
    detectInput: async (
      activation: number | undefined,
      mapping: number | undefined,
      led: number | undefined,
      innerMapping: number | undefined,
      request: DetectInputRequest
    ) => {
      await startDetect(get, set, activation, mapping, led, innerMapping, request, {
        detectInput: proto.DetectInputCommand.create(detectInputCommand(request)),
      });
    },

    testLed: async (profileIdx: number, ledId?: number, durationMs: number = 2000) => {
      const dev = get().hidDevice;
      // The firmware knows profiles by their uid, not where they are in the list
      const profileId = get().config.profiles?.[profileIdx]?.opts?.uid;
      if (!dev || profileId == null) {
        return;
      }
      const infoBuffer = proto.Command.encode(
        proto.Command.create({
          testLed: proto.TestLedCommand.create({
            profileId,
            id: ledId ?? 0xffffffff,
            durationMs,
          }),
        })
      )
        .ldelim()
        .finish();
      const outBuffer = new ArrayBuffer(63);
      new Uint8Array(outBuffer).set(infoBuffer);
      await dev.sendFeatureReport(proto.ReportId.ReportIdCommand, outBuffer);
    },
    scanPinPairs: async (pins: number[] | null) => {
      set((state) => {
        state.pinPairScanning = pins !== null;
        // Pairs still showing as pressed would stay stuck that way once the device stops reporting
        for (const pair of Object.values(state.pinPairs)) {
          pair.held = 0;
        }
      });
      const dev = get().hidDevice;
      if (!dev) {
        return;
      }
      const infoBuffer = proto.Command.encode(
        proto.Command.create({
          scanPinPairs: proto.ScanPinPairsCommand.create({
            enabled: pins !== null,
            pins: pinsMask(pins ?? [], 0),
            pinsHigh: pinsMask(pins ?? [], 32),
          }),
        })
      )
        .ldelim()
        .finish();
      const outBuffer = new ArrayBuffer(63);
      new Uint8Array(outBuffer).set(infoBuffer);
      await dev.sendFeatureReport(proto.ReportId.ReportIdCommand, outBuffer);
    },
    clearPinPairs: () => {
      set((state) => {
        state.pinPairs = {};
      });
    },

    updateConfig: (config: proto.IConfig) => {
      set((state) => {
        state.config = { ...state.config, ...config };
      });
      get().saveConfig();
    },
    loadDefaults: (device: DeviceStatus | ProfileSlot | undefined, presetId?: string) => {
      set((state) => {
        const profile = state.config.profiles![state.currentProfile];
        let type = 'gpio';
        let targetDeviceId: number | undefined = undefined;
        let deviceStatusObj: DeviceStatusLike | undefined = undefined;
        let assignment: proto.IProfileAssignmentInfo | undefined = undefined;

        if (device && 'slotId' in device && 'deviceKind' in device) {
          const slot = device as ProfileSlot;
          targetDeviceId = slot.slotId;
          assignment = slot.item;
          type = slot.deviceKind === 'midi' ? 'midiSerial' : slot.deviceKind;
          deviceStatusObj = Object.values(state.deviceStatus).find(
            (d) =>
              !isMidiOutDevice(d.device) &&
              (d.type === type ||
                (type === 'midiSerial' &&
                  (d.type === 'midiSerial' || d.type === 'bhDrum' || d.type === 'worldTourDrum')))
          );
        } else if (device && 'type' in device) {
          const devStatus = device as DeviceStatus;
          type = devStatus.type;
          if (
            requiresAssignment(type, devStatus.device) &&
            !isDeviceAssigned(type, profile, devStatus.device)
          ) {
            return;
          }
          targetDeviceId = parseInt(devStatus.id, 10);
          if (requiresAssignment(type, devStatus.device) && profile?.assignments) {
            const allSlots = getProfileSlots(profile);
            const matchingSlot = allSlots.find(
              (s) =>
                s.deviceKind === type ||
                (s.deviceKind === 'midi' &&
                  (type === 'midiSerial' || type === 'bhDrum' || type === 'worldTourDrum'))
            );
            if (matchingSlot) {
              targetDeviceId = matchingSlot.slotId;
              assignment = matchingSlot.item;
            }
          }
          deviceStatusObj = devStatus;
        }

        // A slot only matches the controller it's for, so its defaults are for that one, whatever is
        // plugged in now
        if (assignment) {
          deviceStatusObj = {
            id: deviceStatusObj?.id,
            type: deviceStatusObj?.type,
            device: deviceStatusObj?.device,
            wiiExtType: assignment.wiiExt ?? deviceStatusObj?.wiiExtType,
            ps2CntType: assignment.ps2Cnt ?? deviceStatusObj?.ps2CntType,
            snesCntType: assignment.snesCnt ?? deviceStatusObj?.snesCntType,
            joybusCntType: assignment.joybusCnt ?? deviceStatusObj?.joybusCntType,
          };
        }

        const preset = MAPPING_PRESETS.find((p) => p.id === presetId);
        // An RB guitar plugged into a guitar preset still has its frets converted
        const presetHostType = preset
          ? getAssignmentHostType(assignment, preset.source)
          : undefined;
        if (preset) {
          addPresetKeyLabels(
            state.guiDevices,
            getPresetKeyLabels(preset, type, targetDeviceId, deviceStatusObj, presetHostType),
            profile.opts.uid
          );
        }
        let defaults = preset
          ? getPresetMappings(preset, type, targetDeviceId, deviceStatusObj, presetHostType)
          : getDefaultMappings(
              type,
              profile.opts.deviceToEmulate,
              targetDeviceId,
              deviceStatusObj,
              getAssignmentHostType(assignment, profile.opts.deviceToEmulate)
            );
        if (type === 'wii' && targetDeviceId != null) {
          defaults = moveWiiDrumNotesToMidiSlot(
            (profile.assignments ?? []).map((list) => (list.assignments ??= [])),
            profile.opts.deviceSlotIdVersion ?? 0,
            targetDeviceId,
            defaults
          );
        }
        profile.mappings!.push(...defaults);
        state.config = {
          ...state.config,
          profiles: [
            ...state.config.profiles!.map((prevProfile, prevIndex) =>
              prevIndex === state.currentProfile ? profile : prevProfile
            ),
          ],
        };
        state.mappingStatus[state.currentProfile] = Object.fromEntries(
          profile.mappings!.map((x, i) => [i, new MappingStatus(i, x)])
        );
        state.activationStatus[state.currentProfile] = Object.fromEntries(
          profile.assignments!.map((x, listIdx) => [
            listIdx,
            x.assignments!.map((x, i) => new ActivationStatus(i, x!)),
          ])
        );
        state.activationListStatus[state.currentProfile] = Object.fromEntries(
          profile.assignments!.map((_, listIdx) => [listIdx, new ActivationListStatus(listIdx)])
        );
        state.ledStatus[state.currentProfile] = Object.fromEntries(
          profile.leds!.map((x, i) => [i, new LedStatus(i, x)])
        );
      });
      get().saveConfig();
    },
    deleteDevice: (id: string) => {
      set((state) => {
        const idNum = parseInt(id, 10);
        if (!state.deviceStatus[id]) {
          return;
        }
        delete state.deviceStatus[id];
        for (const k of Object.keys(state.deviceStatus)) {
          if (state.deviceStatus[k].parentId === id) {
            delete state.deviceStatus[k];
          }
        }
        state.config.profiles = state.config.profiles!.map((p) => ({
          ...p,
          mappings: p.mappings?.filter((x) => !inputUsesDevice(x.input, idNum)),
          assignments: p.assignments?.map((x) => ({
            ...x,
            assignments: x.assignments?.filter(
              (y) =>
                (!y.input || !inputUsesDevice(y.input.input, idNum)) &&
                (!y.inputAnyTime || !inputUsesDevice(y.inputAnyTime.input, idNum))
            ),
          })),
          leds: p.leds?.filter(
            (x) => !x.mapping.inputMapping || !inputUsesDevice(x.mapping.inputMapping.input, idNum)
          ),
        }));
        // Status is keyed by mapping index, so rebuild it to line up with the shortened mappings
        state.mappingStatus = state.config.profiles.map((p) =>
          Object.fromEntries((p.mappings ?? []).map((x, i) => [i, new MappingStatus(i, x)]))
        );
      });
      get().saveConfig();
    },
    addDevice: (type: string, parentId?: string, fill?: (device: proto.IDevice) => void) => {
      let id = '0';
      set((state) => {
        if (isSingletonDeviceKind(type)) {
          const existing = Object.values(state.deviceStatus).find((x) => x.type === type);
          if (existing) {
            id = existing.id;
            fill?.(existing.device);
            return;
          }
        }
        if (Object.keys(state.deviceStatus).length) {
          id = (
            Math.max(...Object.values(state.deviceStatus).map((x) => x.device.deviceid)) + 1
          ).toString();
        }
        const status = createDefault(type, id, parentId);
        fill?.(status.device);
        state.deviceStatus[id] = status;
      });
      get().saveConfig();
      return id;
    },
    onReport: (evt: HIDInputReportEvent) => {
      if (evt.reportId !== proto.ReportId.ReportIdConfig) {
        return;
      }
      const eventList = proto.EventList.decodeDelimited(new Uint8Array(evt.data.buffer));
      if (!eventList.event.length) {
        return;
      }
      // Events in one report arrived together, so they share a time
      const receivedAt = performance.now();
      const { applyEvents } = get();
      if (eventList.event.every((event) => liveEventKey(event) !== null)) {
        queueLiveEvents(eventList.event, (events) => applyEvents(events, receivedAt));
        return;
      }
      // Anything else is applied now, after the live values held from before it, so they stay in order
      const held = takeLiveEvents();
      applyEvents(held.length ? [...held, ...eventList.event] : eventList.event, receivedAt);
    },
    applyEvents: (events: proto.IEvent[], receivedAt: number) => {
      let btConnected = false;
      let reloaded = false;
      set((state) => {
        for (const deviceEvent of events) {
          if (deviceEvent.midiDebug) {
            state.midiData.push([...deviceEvent.midiDebug.data!]);
            state.midiTimes.push(receivedAt);
            if (state.midiData.length > MAX_MIDI_DEBUG_EVENTS) {
              state.midiData.splice(0, state.midiData.length - MAX_MIDI_DEBUG_EVENTS);
              state.midiTimes.splice(0, state.midiTimes.length - MAX_MIDI_DEBUG_EVENTS);
            }
          }
          if (deviceEvent.cycle) {
            if (deviceEvent.cycle.id in state.deviceStatus) {
              state.deviceStatus[deviceEvent.cycle.id].cycleState = deviceEvent.cycle.state;
            }
          }
          if (deviceEvent.toggle) {
            if (deviceEvent.toggle.id in state.deviceStatus) {
              state.deviceStatus[deviceEvent.toggle.id].toggleState = deviceEvent.toggle.state;
            }
          }
          if (deviceEvent.console) {
            state.console = (state.console + deviceEvent.console.data).slice(-MAX_CONSOLE_CHARS);
          }
          if (deviceEvent.reload && !state.updating) {
            state.waitingForReload = true;
          }
          if (deviceEvent.loaded && !state.updating) {
            // The reload kept the connection, so there's no reconnect to wait for
            state.waitingForReload = false;
            reloaded = true;
          }
          if (deviceEvent.ps2) {
            if (deviceEvent.ps2.id in state.deviceStatus) {
              state.deviceStatus[deviceEvent.ps2.id].ps2CntType = deviceEvent.ps2.type;
            }
          }
          if (deviceEvent.snes) {
            if (deviceEvent.snes.id in state.deviceStatus) {
              state.deviceStatus[deviceEvent.snes.id].snesCntType = deviceEvent.snes.type;
            }
          }
          if (deviceEvent.joybus) {
            if (deviceEvent.joybus.id in state.deviceStatus) {
              state.deviceStatus[deviceEvent.joybus.id].joybusCntType = deviceEvent.joybus.type;
            }
          }
          if (deviceEvent.usb) {
            const event = deviceEvent.usb;
            event.subtype = normalizeSubType(event.subtype);
            if (event.id in state.deviceStatus) {
              const usbDevices = state.deviceStatus[event.id].usbDevices;
              const targetKey = usbDeviceKey(event);
              for (const [key, existing] of Object.entries(usbDevices)) {
                if (
                  Number(key) === targetKey ||
                  (existing.port === event.port && existing.interface === event.interface)
                ) {
                  delete usbDevices[Number(key)];
                }
              }
              if (event.connected) {
                usbDevices[targetKey] = event;
              }
            }
          }
          if (deviceEvent.bt) {
            deviceEvent.bt.subtype = normalizeSubType(deviceEvent.bt.subtype);
            if (deviceEvent.bt.id in state.deviceStatus) {
              const id = deviceEvent.bt.sourceId ?? 0;
              if (deviceEvent.bt.connected) {
                state.deviceStatus[deviceEvent.bt.id].btDevices[id] = deviceEvent.bt;
              } else {
                delete state.deviceStatus[deviceEvent.bt.id].btDevices[id];
              }
            }
            if (deviceEvent.bt.connected) {
              btConnected = true;
            }
          }
          if (deviceEvent.wii) {
            if (deviceEvent.wii.id in state.deviceStatus) {
              state.deviceStatus[deviceEvent.wii.id].wiiExtType = deviceEvent.wii.extension;
            }
          }
          if (deviceEvent.device) {
            const device = deviceEvent.device;
            if (device.id in state.deviceStatus) {
              const status = state.deviceStatus[device.id];
              status.connected = device.connected;
              if (device.updating !== undefined) {
                status.updating = !!device.updating;
              }
              if (device.progress !== undefined && device.progress !== null) {
                status.updateProgress = device.progress;
              }
              if (device.battery !== undefined && device.battery !== null) {
                status.battery = device.battery;
              }
              status.hostConnected = device.hostConnected ?? undefined;
              if (device.rebooting !== undefined && device.rebooting !== null) {
                status.rebooting = !!device.rebooting;
              }
              // Only sent while connected, and checked again whenever it reconnects
              status.wrongChip = device.connected ? (device.wrongChip ?? status.wrongChip) : false;
            }
          }
          if (deviceEvent.crkdDrum) {
            console.log(deviceEvent.crkdDrum);
            if (deviceEvent.crkdDrum.id in state.deviceStatus) {
              state.deviceStatus[deviceEvent.crkdDrum.id].crkdDrumCalibration[
                deviceEvent.crkdDrum.type
              ] = deviceEvent.crkdDrum.data;
            }
          }
          if (deviceEvent.pinPair && state.pinPairScanning) {
            applyPinPairEvent(state.pinPairs, deviceEvent.pinPair);
          }
          if (!state.polling) {
            continue;
          }
          if (deviceEvent.button) {
            if (state.mappingStatus.length) {
              const mappings = state.mappingStatus[state.currentProfile ?? 0];
              if (deviceEvent.button.id in mappings) {
                const mapping = mappings[deviceEvent.button.id];
                mapping.state = deviceEvent.button.state ? 65535 : 0;
                mapping.stateRaw = deviceEvent.button.stateRaw ? 65535 : 0;
              }
            }
          }
          if (deviceEvent.axis) {
            if (state.mappingStatus.length) {
              const mappings = state.mappingStatus[state.currentProfile ?? 0];
              if (deviceEvent.axis.id in mappings) {
                const mapping = mappings[deviceEvent.axis.id];
                mapping.state = deviceEvent.axis.state!;
                mapping.stateRaw = deviceEvent.axis.stateRaw!;
              }
            }
          }
          if (deviceEvent.pin) {
            state.detected = deviceEvent.pin.pin;
            state.detecting = false;
          }
          if (deviceEvent.inputDetection && state.detectInputRequest) {
            state.detectedInput = detectedInput(
              state.detectInputRequest,
              deviceEvent.inputDetection
            );
            state.detecting = false;
          }
          if (deviceEvent.trigger) {
            if (state.activationStatus.length) {
              const mappings = state.activationStatus[state.currentProfile ?? 0];
              if (
                deviceEvent.trigger.listId in mappings &&
                deviceEvent.trigger.id in mappings[deviceEvent.trigger.listId]
              ) {
                const mapping = mappings[deviceEvent.trigger.listId][deviceEvent.trigger.id];
                mapping.state = deviceEvent.trigger.state!;
                mapping.stateRaw = deviceEvent.trigger.stateRaw!;
              }
            }
          }
          if (deviceEvent.activationList) {
            if (state.activationListStatus.length) {
              const statuses = state.activationListStatus[state.currentProfile ?? 0];
              if (deviceEvent.activationList.listId in statuses) {
                statuses[deviceEvent.activationList.listId].state =
                  deviceEvent.activationList.state!;
              }
            }
          }
          if (deviceEvent.led) {
            if (state.ledStatus.length) {
              const mappings = state.ledStatus[state.currentProfile ?? 0];
              if (deviceEvent.led.id in mappings) {
                const mapping = mappings[deviceEvent.led.id];
                mapping.state = deviceEvent.led.state!;
                mapping.stateRaw = deviceEvent.led.stateRaw!;
              }
            }
          }
        }
      });
      if (btConnected) {
        get().refreshBluetoothPairings();
      }
      if (reloaded) {
        get().refreshActiveProfiles();
      }
    },
    refreshActiveProfiles: async () => {
      const state = get();
      const device = state.hidDevice;
      if (!device || state.updating) {
        return;
      }
      const { activeProfiles, deferredMode } = await readActiveProfiles(device);
      if (get().hidDevice !== device) {
        return;
      }
      set((state) => {
        state.activeProfiles = activeProfiles;
        state.deferredMode = deferredMode;
      });
    },
    addProfile: () => {
      set((state) => {
        const defaultAssignment: proto.IProfileAssignment = {
          assignments: [
            {
              consoleType: {
                consoleType: null,
                forcedType: null,
                xinputOnWindows: true,
                ps4OrPs5Mode: false,
                ps4OrPs5Auto: true,
              },
            },
          ],
        };
        const newIdx = profileInsertIndex(state.config.profiles);
        const profiles = [...(state.config.profiles || [])];
        profiles.splice(newIdx, 0, {
          opts: {
            faceButtonMappingMode: proto.FaceButtonMappingMode.LegendBased,
            deviceToEmulate: proto.SubType.Gamepad,
            deviceSlotIdVersion: SLOT_ID_VERSION_LATEST,
            name: i18next.t('profileDefaults.name'),
            uid: Math.max(0, ...(state.config.profiles?.map((x) => x.opts.uid) || [])) + 1,
            // Older versions of the tool open a wizard for profiles without this
            setUp: true,
          },
          assignments: [defaultAssignment],
          mappings: [],
          leds: [],
        });
        state.config = { ...state.config, profiles };
        // Standby lighting moved down one to make room
        if (state.lastProfile >= newIdx) {
          state.lastProfile += 1;
        }
        state.currentProfile = newIdx;
        state.mappingStatus.splice(newIdx, 0, []);
        state.activationStatus.splice(newIdx, 0, {
          0: [new ActivationStatus(0, defaultAssignment.assignments![0])],
        });
        state.activationListStatus.splice(newIdx, 0, {
          0: new ActivationListStatus(0),
        });
        state.ledStatus.splice(newIdx, 0, []);
      });
      get().saveConfig();
    },
    addStandbyProfile: () => {
      set((state) => {
        if (state.config.profiles?.some((x) => x.opts.standbyLighting)) {
          return;
        }
        // Above the global profile, if there is one
        const globalIdx = state.config.profiles?.findIndex((x) => x.opts.globalProfile) ?? -1;
        insertPinnedProfile(
          state,
          globalIdx === -1 ? (state.config.profiles?.length ?? 0) : globalIdx,
          { name: i18next.t('profileDefaults.standbyName'), standbyLighting: true }
        );
      });
      get().saveConfig();
    },
    addGlobalProfile: () => {
      set((state) => {
        if (state.config.profiles?.some((x) => x.opts.globalProfile)) {
          return;
        }
        insertPinnedProfile(state, state.config.profiles?.length ?? 0, {
          name: i18next.t('profileDefaults.globalName'),
          globalProfile: true,
        });
      });
      get().saveConfig();
    },
    cloneProfile: (id: number) => {
      set((state) => {
        const sourceProfile = state.config.profiles?.[id];
        if (!sourceProfile) {
          return;
        }
        const cloned: proto.IProfile = proto.Profile.decode(
          proto.Profile.encode(sourceProfile).finish()
        );
        const newUid =
          Math.max(0, ...(state.config.profiles?.map((x) => x.opts?.uid ?? 0) || [])) + 1;
        cloned.opts = {
          ...cloned.opts,
          name: i18next.t('profileDefaults.copyName', {
            name: sourceProfile.opts?.name ?? i18next.t('profileDefaults.name'),
          }),
          uid: newUid,
        };
        // The copy gets the labels that were only shown in the profile it's a copy of
        for (const [labelId, label] of Object.entries(state.guiDevices)) {
          if (label.profiles?.includes(sourceProfile.opts.uid)) {
            state.guiDevices[Number(labelId)] = {
              ...label,
              profiles: [...label.profiles, newUid],
            };
          }
        }
        const newIdx = profileInsertIndex(state.config.profiles);
        const profiles = [...(state.config.profiles || [])];
        profiles.splice(newIdx, 0, cloned);
        state.config = { ...state.config, profiles };
        // Standby lighting moved down one to make room
        if (state.lastProfile >= newIdx) {
          state.lastProfile += 1;
        }
        state.currentProfile = newIdx;
        state.mappingStatus = state.config.profiles!.map((p) =>
          Object.fromEntries((p.mappings ?? []).map((x, i) => [i, new MappingStatus(i, x)]))
        );
        state.activationStatus = state.config.profiles!.map((p) =>
          Object.fromEntries(
            (p.assignments ?? []).map((x, listIdx) => [
              listIdx,
              (x.assignments ?? []).map((a, i) => new ActivationStatus(i, a!)),
            ])
          )
        );
        state.activationListStatus = state.config.profiles!.map((p) =>
          Object.fromEntries(
            (p.assignments ?? []).map((_, listIdx) => [listIdx, new ActivationListStatus(listIdx)])
          )
        );
        state.ledStatus = state.config.profiles!.map((p) =>
          Object.fromEntries((p.leds ?? []).map((x, i) => [i, new LedStatus(i, x)]))
        );
      });
      get().saveConfig();
    },

    disconnect: async () => {
      stopInUseRetryTimer();
      const state = get();
      const dev = state.hidDevice;
      dev?.removeEventListener('inputreport', state.onReport);
      // Live values still held are this device's, and its mappings may not be there for the next one
      takeLiveEvents();
      if (dev?.opened) {
        if (state.keepaliveTimeout) {
          stopKeepaliveTimer(state.keepaliveTimeout);
        }
        try {
          const infoBuffer2 = proto.Command.encode(
            proto.Command.create({
              disconnect: proto.DisconnectCommand.create({}),
            })
          )
            .ldelim()
            .finish();
          const outBuffer2 = new ArrayBuffer(63);
          new Uint8Array(outBuffer2).set(infoBuffer2);
          await state.hidDevice?.sendFeatureReport(proto.ReportId.ReportIdCommand, outBuffer2);
        } catch (e) {
          // if the device was already disconnected this can error and that is fine
        }
        dev?.close();
      }
      // Firmware updates have their own timeout, as they take a lot longer to come back
      const awaitingReload = state.waitingForReload && !state.updating;
      const overWebUsb = dev instanceof WebUsbConfigDevice;
      set((state) => {
        state.webUsbReconnectNeeded = overWebUsb && state.waitingForReload;
        state.keepaliveTimeout = undefined;
        state.connected = state.waitingForReload;
        state.hung = false;
        state.hungOnConnect = false;
        state.configLoadError = null;
        state.unreadableConfig = null;
        state.updating = false;
        state.hidDevice = undefined;
      });
      // The controller may come back in a mode without the config interface (like a profile that
      // forces PS3 mode), which we never see, so stop waiting for it eventually. Over WebUSB it waits on
      // the user picking it again instead, which finds that out
      if (awaitingReload && !overWebUsb) {
        stopReloadReconnectTimer();
        const isBluetooth = dev instanceof BluetoothConfigDevice;
        reloadReconnectTimer = setTimeout(
          () => {
            reloadReconnectTimer = undefined;
            if (get().hidDevice || !get().waitingForReload) {
              return;
            }
            set((state) => {
              state.waitingForReload = false;
              state.connected = false;
              state.reloadLost = true;
            });
          },
          isBluetooth
            ? BLUETOOTH_RECONNECT_ATTEMPTS * BLUETOOTH_RECONNECT_DELAY_MS
            : RELOAD_RECONNECT_TIMEOUT_MS
        );
      }
    },
    reconnect: async (device: HIDDevice) => {
      stopReloadReconnectTimer();
      if (!device.opened) {
        await device.open();
      }
      void rememberController(device);
      const finishingUpdate = get().applyingUpdate;
      stopFirmwareApplyProgress();
      // The bootloader rolls back if the new firmware doesn't start, and a bad flash would leave
      // the old version running, so make sure the version actually changed
      const {
        version: firmwareVersion,
        build: firmwareBuild,
        latest: updateApplied,
      } = finishingUpdate
        ? await checkFirmwareVersion(device)
        : { version: get().firmwareVersion, build: get().firmwareBuild, latest: false };
      set(
        (state) => ({
          ...state,
          hidDevice: device,
          firmwareVersion,
          firmwareBuild,
          connected: true,
          hung: false,
          polling: true,
          waitingForReload: false,
          reloadLost: false,
          webUsbReconnectNeeded: false,
          ...(finishingUpdate
            ? {
                updating: false,
                applyingUpdate: false,
                updatePercentage: 0,
                latest: updateApplied,
                updateError: updateApplied ? undefined : ('notApplied' as const),
              }
            : {}),
        }),
        true
      );
      device.addEventListener('inputreport', get().onReport);
      stopKeepaliveTimer(get().keepaliveTimeout);
      const timeout = startKeepaliveTimer(() => get().sendKeepAlive(), KEEPALIVE_INTERVAL_MS);
      await device.sendFeatureReport(proto.ReportId.ReportIdKeepalive, new Uint8Array([0]));
      if (finishingUpdate && updateApplied) {
        // What the board reports about itself came from the firmware that was just replaced. The
        // new one can need things the old one didn't (eg the radio firmware area gaining the CYW43
        // bluetooth firmware), so ask again
        try {
          const info = await readConfigInfo(device, false);
          const flashTooSmallForOta = !!info.flashTooSmallForOta;
          set((state) => {
            state.missingStaticFirmware = !!info.missingStaticFirmware;
            state.radioFirmwareVersion = info.radioFirmwareVersion ?? null;
            state.flashTooSmallForOta = flashTooSmallForOta;
            // The update went in, so a board too small for OTA has nothing left to update to
            state.uf2Required = needsUf2BeforeOta(firmwareBuild, state.type);
            state.streamedFirmwareUpload = !!info.streamedFirmwareUpload;
            state.rpcs3ModeCommand = !!info.rpcs3ModeCommand;
            state.gpioCount = info.gpioCount || 30;
          });
          if (info.radioFirmwareVersion != null) {
            const image = await fetchBundledRadioFirmware();
            set((state) => {
              state.bundledRadioFirmwareVersion = image ? radioFirmwareVersionOf(image) : null;
            });
          }
        } catch (e) {
          console.error('Failed to read the updated firmware info', e);
        }
      }
      const { activeProfiles, deferredMode } = await readActiveProfiles(device);
      const state = get();
      if (state.config.profiles![state.currentProfile]) {
        const infoBuffer2 = proto.Command.encode(
          proto.Command.create({
            setProfile: proto.SetProfileCommand.create({
              profileId: state.config.profiles![state.currentProfile].opts.uid,
              instanceId: state.currentProfileInstance ?? 0,
            }),
          })
        )
          .ldelim()
          .finish();
        const outBuffer2 = new ArrayBuffer(63);
        new Uint8Array(outBuffer2).set(infoBuffer2);
        await state.hidDevice?.sendFeatureReport(proto.ReportId.ReportIdCommand, outBuffer2);
      }
      set(
        (state) => ({
          ...state,
          keepaliveTimeout: timeout,
          activeProfiles,
          deferredMode,
          waitingForReload: false,
        }),
        true
      );
      // Anything changed while the device was re-enumerating, or a save it cut off, hasn't reached
      // it yet. Only then, as resending otherwise would overwrite aux the device changed itself
      if (get().pendingSave) {
        await get().saveConfig();
      }
      // The radio firmware area isn't part of the app image, so an update that needs a newer one
      // isn't finished until it's written too. Without it the new firmware may have no bluetooth
      if (finishingUpdate && updateApplied) {
        const after = get();
        const status = radioFirmwareStatus(
          after.radioFirmwareVersion,
          after.bundledRadioFirmwareVersion,
          after.missingStaticFirmware
        );
        if (!after.uf2Required && (status === 'missing' || status === 'outdated')) {
          await after.radioFirmwareUpdate();
        }
      }
    },
    bootloader: async () => {
      const dev = get().hidDevice;
      if (!dev) {
        return;
      }
      await dev.sendFeatureReport(proto.ReportId.ReportIdBootloader, new Uint8Array([0]));
    },
    pollInputs: (poll) =>
      set((state) => {
        state.polling = poll;
      }),
    exportConfig: () => {
      const state = get();
      if (!state.hidDevice || !state.connected) {
        return;
      }
      const { config, aux } = get().buildConfig();
      const buffer = proto.Config.create(config).toJSON();
      const bufferAux = proto.AuxConfigBlock.create(withoutPairings(aux)).toJSON();
      const element = document.createElement('a');
      const file = new Blob([JSON.stringify({ config: buffer, aux: bufferAux })], {
        type: 'text/json',
      });
      element.href = URL.createObjectURL(file);
      element.download = 'config.json';
      document.body.appendChild(element);
      element.click();
    },
    exportUnreadableConfig: () => {
      const { unreadableConfig, configLoadErrorMessage, firmwareVersion, firmwareBuild, type } =
        get();
      if (!unreadableConfig) {
        return;
      }
      const { main, savedMain, auxSize } = unreadableConfig;
      const contents = {
        error: configLoadErrorMessage,
        firmwareVersion,
        firmwareBuild,
        type,
        configuratorVersion: `${__CONFIGURATOR_VERSION__} (${__CONFIGURATOR_COMMIT__})`,
        main: bytesToBase64(main),
        savedMain: bytesToBase64(savedMain),
        // Only its size, as it has the bluetooth pairing keys in it
        auxSize,
      };
      const element = document.createElement('a');
      element.href = URL.createObjectURL(
        new Blob([JSON.stringify(contents)], { type: 'text/json' })
      );
      element.download = 'unreadable-config.json';
      document.body.appendChild(element);
      element.click();
      element.remove();
    },
    loadConfig: async (file: File | null) => {
      try {
        const data = JSON.parse((await file?.text()) ?? '');
        const config = proto.Config.fromObject(data.config);
        const aux = proto.AuxConfigBlock.fromObject(data.aux);
        await get().replaceConfig(config, aux);
      } catch (e) {
        console.log(e);
      }
    },
    addProfilesFromConfig: ({ config, aux }: ConfigFile, picked: number[]) => {
      set((state) => {
        const before = current(state);
        const merge = mergeProfiles(
          {
            profiles: before.config.profiles ?? [],
            devices: before.deviceStatus,
            guiDevices: before.guiDevices,
          },
          config,
          picked
        );
        if (merge.firstAdded === -1) {
          return;
        }
        for (const { device, type, parentId, sourceId } of merge.addedDevices) {
          const id = device.deviceid.toString();
          const status = new DeviceStatus(id, type, device, parentId);
          status.cycleState = aux.states.find((x) => x.id === sourceId)?.state ?? 0;
          status.toggleState = aux.toggleStates.find((x) => x.id === sourceId)?.state ?? false;
          state.deviceStatus[id] = status;
        }
        state.guiDevices = merge.guiDevices;
        // Devices that sync their calibration keep the one they have here, so existing profiles go first
        const existing = new Set((before.config.profiles ?? []).map((x) => x.opts.uid));
        const isExisting = (x: proto.IProfile) => existing.has(x.opts.uid);
        let ordered = [
          ...merge.profiles.filter(isExisting),
          ...merge.profiles.filter((x) => !isExisting(x)),
        ];
        const devices = storeDevices(state);
        for (const id of merge.sharedDeviceIds) {
          if (devices.find((x) => x.deviceid === id)?.syncCalibration) {
            ordered = unifyCalibrations(devices, ordered, id);
          }
        }
        const byUid = new Map(ordered.map((x) => [x.opts.uid, x]));
        const profiles = merge.profiles.map((x) => byUid.get(x.opts.uid)!);
        const lastUid = before.config.profiles?.[before.lastProfile]?.opts.uid;
        state.config = { ...state.config, profiles };
        state.lastProfile = Math.max(
          0,
          profiles.findIndex((x) => x.opts.uid === lastUid)
        );
        state.currentProfile = merge.firstAdded;
        state.mappingStatus = profiles.map((p) =>
          Object.fromEntries((p.mappings ?? []).map((x, i) => [i, new MappingStatus(i, x)]))
        );
        state.activationStatus = profiles.map((p) =>
          Object.fromEntries(
            (p.assignments ?? []).map((x, listIdx) => [
              listIdx,
              (x.assignments ?? []).map((a, i) => new ActivationStatus(i, a)),
            ])
          )
        );
        state.activationListStatus = profiles.map((p) =>
          Object.fromEntries(
            (p.assignments ?? []).map((_, listIdx) => [listIdx, new ActivationListStatus(listIdx)])
          )
        );
        state.ledStatus = profiles.map((p) =>
          Object.fromEntries((p.leds ?? []).map((x, i) => [i, new LedStatus(i, x)]))
        );
      });
      get().saveConfig();
    },
    importLegacyConfig: async (files: File[], options?: LegacyImportOptions) => {
      if (!files.length) {
        return;
      }
      let result: ReturnType<typeof importLegacyConfigs>;
      const name = (file: File) => file.name.replace(/\.[^.]*$/, '');
      try {
        result = importLegacyConfigs(
          await Promise.all(
            files.map(async (file) => ({
              data: new Uint8Array(await file.arrayBuffer()),
              name: name(file),
            }))
          ),
          options
        );
      } catch (e) {
        console.log(e);
        set((state) => {
          state.legacyImportWarnings = [
            legacyWarning('legacyImport.readFailed', {
              count: files.length,
              error: legacyErrorReason(e),
            }),
          ];
        });
        return;
      }
      await get().replaceConfig(result.config, result.aux, {
        legacyImportWarnings: result.warnings,
      });
    },
    importLegacySellerConfig: async (tool: BuilderToolConfig, device: BuilderDeviceConfig) => {
      const result = importLegacyConfigs([
        {
          data: device.data,
          name: device.productName || tool.toolName || 'Imported',
        },
      ]);
      const warnings = [...result.warnings];
      if (device.productName) {
        result.config.deviceName = truncateProfileName(device.productName);
      }
      if (device.vendorName) {
        result.config.manufacturerName = truncateProfileName(device.vendorName);
      }
      const toImageFile = (bytes: Uint8Array, name: string) => {
        const isJpeg = bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8;
        return new File([new Uint8Array(bytes)], name, {
          type: isJpeg ? 'image/jpeg' : 'image/png',
        });
      };
      let logo: Uint8Array = new Uint8Array();
      if (tool.logo.length > 0) {
        try {
          logo = await resizeSellerLogo(toImageFile(tool.logo, 'logo.png'));
        } catch (e) {
          console.warn('Failed to resize legacy seller logo', e);
          warnings.push(legacyWarning('legacyImport.sellerLogoFailed'));
        }
      }
      if (logo.length === 0) {
        try {
          const response = await fetch('/icons/logo.png');
          if (response.ok) {
            logo = new Uint8Array(await response.arrayBuffer());
          }
        } catch {
          // Keep empty logo if the default asset isn't reachable
        }
      }
      let favicon: Uint8Array | undefined;
      if (tool.icon.length > 0) {
        try {
          favicon = await resizeSellerFavicon(toImageFile(tool.icon, 'favicon.png'));
        } catch (e) {
          console.warn('Failed to resize legacy seller favicon', e);
          warnings.push(legacyWarning('legacyImport.sellerFaviconFailed'));
        }
      }
      const sellerConfig: proto.ISellerConfig = {
        name: tool.toolName || i18next.t('commercial.defaultToolName'),
        logo,
        ...(favicon ? { favicon } : {}),
      };
      result.config.guiConfig = [
        ...(result.config.guiConfig ?? []).filter((x) => !x.seller),
        proto.GuiConfig.create({ deviceid: 0, seller: sellerConfig }),
      ];
      await get().replaceConfig(result.config, result.aux, {
        legacyImportWarnings: warnings,
      });
    },
    replaceConfig: async (config, aux, extra) => {
      const { unreadableConfig, hidDevice } = get();
      if (unreadableConfig) {
        // Connecting stopped before telling the device the tool is up
        await hidDevice?.sendFeatureReport(proto.ReportId.ReportIdLoaded, new Uint8Array([0]));
      }
      stopKeepaliveTimer(get().keepaliveTimeout);
      const timeout = startKeepaliveTimer(() => get().sendKeepAlive(), KEEPALIVE_INTERVAL_MS);
      set(
        (old) => ({
          ...old,
          ...InitState(config, aux),
          // Preserve session and board capabilities that don't come from the config itself
          seller: old.seller,
          sellerCheck: old.sellerCheck,
          loggingIn: old.loggingIn,
          loginError: old.loginError,
          simpleMode: old.simpleMode,
          type: old.type,
          gpioCount: old.gpioCount,
          latest: old.latest,
          firmwareNewer: old.firmwareNewer,
          missingStaticFirmware: old.missingStaticFirmware,
          radioFirmwareVersion: old.radioFirmwareVersion,
          bundledRadioFirmwareVersion: old.bundledRadioFirmwareVersion,
          uf2Required: old.uf2Required,
          flashTooSmallForOta: old.flashTooSmallForOta,
          streamedFirmwareUpload: old.streamedFirmwareUpload,
          rpcs3ModeCommand: old.rpcs3ModeCommand,
          // A save still sending its chunks would interleave with ours, so let it finish first
          writing: old.writing,
          writeTimeout: old.writeTimeout,
          // Sending it only changes the live config, flash still has the old one until it's saved
          savedConfig: old.savedConfig,
          // The device keeps its own pairings, whatever the new config has
          bluetoothStates: old.bluetoothStates,
          tlvEntries: old.tlvEntries,
          configModified: true,
          connected: true,
          keepaliveTimeout: timeout,
          ...extra,
        }),
        true
      );
      await get().saveConfig();
      // The device reloads the new config in place and keeps polling the profile the tool last
      // picked, which may not exist any more, so pick the current one again
      try {
        await get().setActiveProfile(get().currentProfile.toString());
      } catch (e) {
        // A config that changes how the device enumerates makes it re-enumerate, which can cut this
        // off. Reconnecting picks the profile again, so that's fine.
        if (!get().waitingForReload) {
          throw e;
        }
        console.log('The device reloaded before its profile was picked again', e);
      }
    },
    factoryReset: async () => {
      // With a config that couldn't be read, the one here isn't this controller's
      const peripheralBoot = get().unreadableConfig
        ? undefined
        : get().buildConfig().config.peripheralBoot;
      await get().replaceConfig(
        proto.Config.create({
          devices: [],
          profiles: [],
          xboxOneLegacyAdapter: true,
          // Whether this board boots as a peripheral is part of how it was flashed, not its setup
          peripheralBoot,
        }),
        proto.AuxConfigBlock.create({ states: [], bluetoothStates: [], tlvEntries: [] })
      );
    },
    clearLegacyImportWarnings: () =>
      set((state) => {
        state.legacyImportWarnings = [];
      }),
    buildUf2: async (pico2: boolean) => {
      await waitForBranding();
      const { buffer, mainLen, auxLen } = get().buildConfigBuffer(true);
      await buildUf2FromConfig(pico2, { buffer, mainLen, auxLen });
    },
    saveConfig: async (immediate = false, committing = false) => {
      // The config sent has the branding in it, so it can't go before the branding is here
      await waitForBranding();
      if (get().brandingPending) {
        console.warn('Config write skipped, its branding never arrived');
        return false;
      }
      const state = get();
      if (state.updating) {
        console.warn('Config write deferred during firmware update');
        set((state) => {
          state.pendingSave = true;
        });
        return false;
      }
      if (state.configLoadError) {
        return false;
      }
      // hidDevice is gone while the device re-enumerates after a reload, reconnect sends this
      // config once it is back
      if (!state.hidDevice || !state.connected) {
        if (state.connected) {
          set((state) => {
            state.pendingSave = true;
          });
        }
        return false;
      }
      // debounce writes so we don't trash the flash on the pico
      const now = +new Date();
      if ((!immediate && now - state.lastUpdate < 1000) || state.writing) {
        if (state.writeTimeout) {
          clearTimeout(state.writeTimeout);
        }
        set((state) => {
          state.writeTimeout = setTimeout(() => get().saveConfig(), 500);
        });
        return false;
      }
      set((state) => {
        state.lastUpdate = now;
      });
      const { buffer, mainLen, auxLen } = get().buildConfigBuffer(false, committing);
      const crc = new CRC32().calculate(buffer);
      // Don't write if nothing has changed
      if (crc === state.crc) {
        return buffer.slice(0, mainLen);
      }
      // The write reloads the device, so what else is plugged in has to be known before that
      void rememberController(state.hidDevice);
      set((state) => {
        state.writing = true;
        state.crc = crc;
        state.detecting = false;
        state.polling = false;
      });
      try {
        const infoBuffer = proto.ConfigInfo.encode(
          proto.ConfigInfo.create({
            dataSize: buffer.length,
            dataCrc: crc,
            auxSize: auxLen,
            mainSize: mainLen,
            magic,
          })
        )
          .ldelim()
          .finish();
        const outBuffer = new ArrayBuffer(63);
        new Uint8Array(outBuffer).set(infoBuffer);
        await state.hidDevice?.sendFeatureReport(proto.ReportId.ReportIdConfigInfo, outBuffer);
        if (buffer.length === 0) {
          set((state) => {
            state.writing = false;
          });
          return buffer.slice(0, mainLen);
        }
        let start = 0;
        const len = 63;
        while (start < buffer.length) {
          const slice = new ArrayBuffer(63);
          new Uint8Array(slice).set(buffer.slice(start, start + len));
          start += len;
          await state.hidDevice?.sendFeatureReport(proto.ReportId.ReportIdConfig, slice);
        }
      } catch (e) {
        // Left set, writing would stop the keepalives and every later save for good
        console.error('Failed to write config', e);
        set((state) => {
          state.writing = false;
          state.polling = true;
          // so the next save sends it again instead of thinking the device already has it
          state.crc = 0;
          state.pendingSave = true;
        });
        return false;
      }
      set((state) => {
        state.writing = false;
        state.polling = true;
        state.waitingForReload = true;
        state.pendingSave = false;
      });
      return buffer.slice(0, mainLen);
    },
    buildConfigBuffer: (shareable = false, committing = true) => {
      const { config, aux } = get().buildConfig();
      if (!committing) {
        // Every write reloads the device, so typing a name would reload it on each keystroke. The
        // device keeps the saved name until the next save
        config.deviceName = savedDeviceName(get().savedConfig);
        config.manufacturerName = savedManufacturerName(get().savedConfig);
        // Same for the seller branding
        const seller = savedSellerConfig(get().savedConfig);
        config.guiConfig = (config.guiConfig ?? []).filter((x) => !x.seller);
        if (seller) {
          config.guiConfig.push({ deviceid: 0, seller });
        }
      }
      const bufferMain = encodeMainConfig(config);
      const bufferAux = proto.AuxConfigBlock.encode(
        shareable ? withoutPairings(aux) : aux
      ).finish();
      const buffer: Uint8Array = new Uint8Array(bufferMain.length + bufferAux.length);
      buffer.set(bufferMain, 0);
      buffer.set(bufferAux, bufferMain.length);
      return { buffer, mainLen: bufferMain.length, auxLen: bufferAux.length };
    },
    buildConfig: () => {
      const state = get();
      const config = { ...state.config };
      config.devices = Object.values(state.deviceStatus)
        .filter((x) => !x.parentId)
        .map((x) => {
          const dev = proto.Device.create(x.device);
          if (dev.peripheral) {
            const subDevices = Object.values(state.deviceStatus)
              .filter((sub) => sub.parentId === x.id)
              .map((sub) => sub.device);
            // Device.create is a shallow copy, so peripheral is still the store's frozen object
            dev.peripheral = proto.PeripheralDevice.create({
              ...dev.peripheral,
              devices: subDevices as proto.Device[],
            });
          }
          return dev;
        });
      // If we are using any of the tap frets then we need slider mappings, otherwise we don't
      // If a subtype supports PS3 mappings, then allow setting the option, otherwise force ps4 mode
      config.profiles = state.mappingStatus.map((x, i) => {
        const profile = config.profiles![i];
        const isPs4Subtype = ps3FallbackSubtypes.includes(profile.opts.deviceToEmulate);
        const isHidOnly = hidOnlySubtypes.includes(profile.opts.deviceToEmulate);
        const profileSlots = getProfileSlots(profile);
        const midiChannels = new Map(
          profileSlots.flatMap((slot) =>
            slot.deviceKind === 'midi' && slot.midiChannel != null
              ? [[getProfileSlotKey(slot.deviceKind, slot.slotId), slot.midiChannel] as const]
              : []
          )
        );
        // The firmware reads each slot's id from here rather than numbering the profile itself. Older
        // versions are numbered within each list, which it still does on its own
        const slotIds =
          (profile.opts?.deviceSlotIdVersion ?? 0) >= 2 ? getProfileSlotIds(profile) : undefined;
        const assignments = profile.assignments?.map((list, listIdx) => ({
          ...list,
          assignments: list.assignments?.map((assignment, idx) => {
            return {
              ...assignment,
              slotId: slotIds?.[listIdx]?.[idx] || null,
              consoleType: assignment.consoleType
                ? {
                    ...assignment.consoleType,
                    xinputOnWindows: !isHidOnly && (assignment.consoleType.xinputOnWindows ?? true),
                    ps4OrPs5Mode: !isPs4Subtype || !!assignment.consoleType.ps4OrPs5Mode,
                    ps4OrPs5Auto: isPs4Subtype && !!assignment.consoleType.ps4OrPs5Auto,
                  }
                : undefined,
              input: assignment.input?.input
                ? {
                    ...assignment.input,
                    input: withSlotMidiChannel(assignment.input.input, midiChannels, profileSlots),
                  }
                : assignment.input,
              inputAnyTime: assignment.inputAnyTime?.input
                ? {
                    ...assignment.inputAnyTime,
                    input: withSlotMidiChannel(
                      assignment.inputAnyTime.input,
                      midiChannels,
                      profileSlots
                    ),
                  }
                : assignment.inputAnyTime,
            };
          }),
        }));
        const firstConsoleType = assignments
          ?.flatMap((l) => l.assignments ?? [])
          .find((a) => a.consoleType)?.consoleType;
        const xinputOnWindows = firstConsoleType?.xinputOnWindows ?? true;
        const ps4OrPs5Mode = !isPs4Subtype || !!firstConsoleType?.ps4OrPs5Mode;
        const ps4OrPs5Auto = isPs4Subtype && !!firstConsoleType?.ps4OrPs5Auto;
        // the firmware only turns the tap frets into a slider value when this is on
        const supportsSlider = Object.values(x).some((x) => {
          const button = x.mapping.mapping.ghButton;
          return (
            !x.mapping.disabled &&
            button != null &&
            button >= proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapGreen &&
            button <= proto.GuitarHeroGuitarButtonType.GuitarHeroGuitar_TapOrange
          );
        });

        return {
          ...profile,
          supportsSlider,
          opts: {
            ...profile.opts,
            // Names from before the limit, or from imported configs, could be longer than the firmware holds
            name: truncateProfileName(profile.opts.name ?? ''),
            supportsSlider,
            xinputOnWindows,
            ps4OrPs5Mode,
            ps4OrPs5Auto,
          },
          assignments,
          mappings: Object.values(x).map(({ mapping }) => ({
            ...mapping,
            input: mapping.input
              ? withSlotMidiChannel(mapping.input, midiChannels, profileSlots)
              : mapping.input,
          })),
          leds: profile.leds?.map((led) => ({
            ...led,
            mapping: {
              ...led.mapping,
              inputMapping: led.mapping.inputMapping
                ? {
                    ...led.mapping.inputMapping,
                    input: withSlotMidiChannel(
                      led.mapping.inputMapping.input,
                      midiChannels,
                      profileSlots
                    ),
                  }
                : led.mapping.inputMapping,
            },
          })),
        };
      });
      config.guiConfig = Object.values(state.guiDevices);
      if (state.toolInfo) {
        config.guiConfig.push({
          deviceid: 0,
          seller: state.toolInfo,
        });
      }
      const states = Object.values(state.deviceStatus)
        .filter((x) => x.type === 'cycle')
        .map((x) =>
          proto.CyclingInputState.create({ id: parseInt(x.id, 10), state: x.cycleState })
        );
      const toggleStates = Object.values(state.deviceStatus)
        .filter((x) => x.type === 'toggle')
        .map((x) =>
          proto.ToggleInputState.create({ id: parseInt(x.id, 10), state: x.toggleState })
        );
      const aux = {
        states,
        toggleStates,
        bluetoothStates: state.bluetoothStates,
        tlvEntries: state.tlvEntries,
        ghArcadeSide: state.ghArcadeSide,
        authTrace: state.authTrace,
      };
      // Until the branding arrives, the config here has a placeholder for it
      if (!state.brandingPending) {
        const bufferMain = encodeMainConfig(config);
        set((old) => ({
          ...old,
          configModified: !equals(bufferMain, old.savedConfig),
        }));
      }
      return { config, aux };
    },
    removeBluetoothPairing: async (id: number) => {
      const mac = get().bluetoothStates.find((x) => x.id === id)?.macAddress;
      // Drop it here straight away, keys and all, so a save sent in the meantime can't bring it back
      set((state) => {
        state.bluetoothStates = state.bluetoothStates.filter((x) => x.id !== id);
        if (mac) {
          state.tlvEntries = state.tlvEntries.filter((entry) => !isBondForMac(entry, mac));
        }
      });
      const state = get();
      if (!state.hidDevice || !state.connected) {
        // Nothing to tell, so it goes out with the rest of the config
        set((state) => {
          state.configModified = true;
        });
        return;
      }
      // The device forgets it (connection, bond and pairing) and saves that itself, so this doesn't
      // wait for the next save or take the rest of the unsaved config with it
      try {
        const cmdBuffer = proto.Command.encode(
          proto.Command.create({
            unpairBluetooth: proto.UnpairBluetoothCommand.create({ id }),
          })
        )
          .ldelim()
          .finish();
        const outBuffer = new ArrayBuffer(63);
        new Uint8Array(outBuffer).set(cmdBuffer);
        await state.hidDevice.sendFeatureReport(proto.ReportId.ReportIdCommand, outBuffer);
      } catch (e) {
        console.error('Failed to send unpair command', e);
        return;
      }
      await delay(250);
      await get().refreshBluetoothPairings();
    },
    forgetBluetoothHosts: async () => {
      const state = get();
      if (!state.hidDevice || !state.connected) {
        return;
      }
      // The device forgets them and saves that itself, keeping the controllers it paired with
      try {
        const cmdBuffer = proto.Command.encode(
          proto.Command.create({
            forgetBluetoothHosts: proto.ForgetBluetoothHostsCommand.create(),
          })
        )
          .ldelim()
          .finish();
        const outBuffer = new ArrayBuffer(63);
        new Uint8Array(outBuffer).set(cmdBuffer);
        await state.hidDevice.sendFeatureReport(proto.ReportId.ReportIdCommand, outBuffer);
      } catch (e) {
        console.error('Failed to send forget hosts command', e);
        return;
      }
      await delay(250);
      await get().refreshBluetoothPairings();
    },
    turnOffController: async (sourceId: number) => {
      const state = get();
      if (!state.hidDevice || !state.connected) {
        return;
      }
      // The controller drops off once it has turned off, which removes it from the list
      try {
        const cmdBuffer = proto.Command.encode(
          proto.Command.create({
            turnOffController: proto.TurnOffControllerCommand.create({ sourceId }),
          })
        )
          .ldelim()
          .finish();
        const outBuffer = new ArrayBuffer(63);
        new Uint8Array(outBuffer).set(cmdBuffer);
        await state.hidDevice.sendFeatureReport(proto.ReportId.ReportIdCommand, outBuffer);
      } catch (e) {
        console.error('Failed to send turn off command', e);
      }
    },
    switchToRpcs3Mode: async () => {
      const state = get();
      if (!state.hidDevice || !state.connected) {
        return;
      }
      try {
        const cmdBuffer = proto.Command.encode(
          proto.Command.create({ rpcs3Mode: proto.Rpcs3ModeCommand.create() })
        )
          .ldelim()
          .finish();
        const outBuffer = new ArrayBuffer(63);
        new Uint8Array(outBuffer).set(cmdBuffer);
        await state.hidDevice.sendFeatureReport(proto.ReportId.ReportIdCommand, outBuffer);
      } catch (e) {
        console.error('Failed to send RPCS3 mode command', e);
        return;
      }
      // It won't come back with the config interface, so don't wait for it
      set((state) => {
        state.waitingForReload = false;
      });
      await get().disconnect();
    },
    scanBluetooth: async () => {
      const state = get();
      if (!state.hidDevice || state.scanningBluetooth) {
        return;
      }
      set((state) => {
        state.scanningBluetooth = true;
      });
      try {
        const cmdBuffer = proto.Command.encode(
          proto.Command.create({
            scan: proto.ScanCommand.create({}),
          })
        )
          .ldelim()
          .finish();
        const outBuffer = new ArrayBuffer(63);
        new Uint8Array(outBuffer).set(cmdBuffer);
        await state.hidDevice.sendFeatureReport(proto.ReportId.ReportIdCommand, outBuffer);
      } catch (e) {
        console.error('Failed to send scan command', e);
      }
      setTimeout(async () => {
        set((state) => {
          state.scanningBluetooth = false;
        });
        await get().refreshBluetoothPairings();
      }, 10000);
    },
    refreshBluetoothPairings: async () => {
      const state = get();
      if (!state.hidDevice || !state.connected || state.refreshingBluetooth || state.updating) {
        return;
      }
      try {
        set((state) => {
          state.refreshingBluetooth = true;
        });
        // Only the aux block is wanted, so the branding can stay where it is
        const { aux: auxData, info } = await readConfigWithRetry(
          state.hidDevice,
          false,
          supportsConfigSeek(state.firmwareBuild)
        );
        const aux = proto.AuxConfigBlock.decode(auxData, info.auxSize);
        set((state) => {
          state.bluetoothStates = aux.bluetoothStates ?? [];
          state.tlvEntries = aux.tlvEntries ?? [];
          state.ghArcadeSide = aux.ghArcadeSide ?? null;
          state.authTrace = aux.authTrace ?? null;
        });
      } catch (e) {
        console.error('Failed to refresh bluetooth pairings', e);
      } finally {
        set((state) => {
          state.refreshingBluetooth = false;
        });
      }
    },
    radioFirmwareUpdate: async () => {
      const state = get();
      const hidDevice = state.hidDevice;
      if (!hidDevice || state.radioFirmwareVersion === null) {
        return;
      }
      set((state) => {
        state.updatePercentage = 1;
        state.updating = true;
        state.updateError = undefined;
        if (state.keepaliveTimeout) {
          stopKeepaliveTimer(state.keepaliveTimeout);
          state.keepaliveTimeout = undefined;
        }
      });
      while (get().sendingKeepAlive || get().writing) {
        await delay(KEEPALIVE_INTERVAL_MS);
      }
      let error: 'radioFirmware' | undefined;
      try {
        const image = await fetchBundledRadioFirmware();
        if (!image) {
          throw new Error('Radio firmware image is unavailable');
        }
        const expected = radioFirmwareVersionOf(image);
        await uploadFirmwareImage(
          hidDevice,
          image,
          true,
          state.streamedFirmwareUpload,
          (fraction) => set((old) => ({ ...old, updatePercentage: 1 + fraction * 98 }))
        );
        // Nothing reboots, so read back what the controller has now. It only takes the table of
        // contents once every entry checks out
        const info = await readConfigInfo(hidDevice, false);
        set((state) => {
          state.radioFirmwareVersion = info.radioFirmwareVersion ?? null;
          state.missingStaticFirmware = !!info.missingStaticFirmware;
        });
        if (info.radioFirmwareVersion !== expected) {
          throw new Error(
            `Controller reports radio firmware ${info.radioFirmwareVersion} after writing ${expected}`
          );
        }
      } catch (e) {
        console.error('Failed to update radio firmware', e);
        error = 'radioFirmware';
      }
      const current = get();
      const timeout =
        current.hidDevice?.opened && !current.keepaliveTimeout
          ? startKeepaliveTimer(() => get().sendKeepAlive(), KEEPALIVE_INTERVAL_MS)
          : current.keepaliveTimeout;
      set((state) => {
        state.updatePercentage = 0;
        state.updating = false;
        state.updateError = error;
        state.keepaliveTimeout = timeout;
      });
    },
    firmwareUpdate: async () => {
      const state = get();
      if (!state.hidDevice) {
        console.error('Cannot update firmware without a connected HID device');
        return;
      }
      // The device refuses it anyway, the update has to come from a UF2 with the matching bootloader
      if (state.uf2Required) {
        console.error('Firmware update requires a UF2 instead of OTA');
        return;
      }
      const hidDevice = state.hidDevice;
      set((state) => {
        state.updatePercentage = 1;
        state.updating = true;
        state.waitingForReload = true;
        state.updateError = undefined;
        if (state.keepaliveTimeout) {
          stopKeepaliveTimer(state.keepaliveTimeout);
          state.keepaliveTimeout = undefined;
        }
      });
      while (get().sendingKeepAlive || get().writing) {
        await delay(KEEPALIVE_INTERVAL_MS);
      }
      let firmwareSize = 0;
      try {
        const updateFile = await (
          await fetch(`santroller_ota_${state.type}.bin`, { cache: 'no-cache' })
        ).bytes();
        firmwareSize = updateFile.length;
        await uploadFirmwareImage(
          hidDevice,
          updateFile,
          false,
          state.streamedFirmwareUpload,
          (fraction) =>
            set((old) => ({
              ...old,
              updatePercentage: 1 + fraction * (FIRMWARE_UPLOAD_PROGRESS_END - 1),
            }))
        );
      } catch (e) {
        console.error('Failed to update firmware', e);
        const current = get();
        const timeout =
          current.hidDevice?.opened && !current.keepaliveTimeout
            ? startKeepaliveTimer(() => get().sendKeepAlive(), KEEPALIVE_INTERVAL_MS)
            : current.keepaliveTimeout;
        set((state) => {
          state.updatePercentage = 0;
          state.updating = false;
          state.waitingForReload = false;
          state.keepaliveTimeout = timeout;
        });
        return;
      }
      await state.disconnect();
      // The controller drops off USB while the bootloader swaps the new firmware in, so keep the
      // progress bar moving until it comes back. The estimate assumes the bootloader only swaps
      // what the images use, older bootloaders swap the whole slot and take longer, so ease
      // towards 99% rather than stopping at the estimate.
      const applyEstimateMs =
        Math.ceil(firmwareSize / FIRMWARE_BLOCK_SIZE) * FIRMWARE_APPLY_MS_PER_SECTOR +
        FIRMWARE_REBOOT_MS;
      const applyStart = Date.now();
      set((state) => {
        state.updating = true;
        state.applyingUpdate = true;
        state.updatePercentage = FIRMWARE_UPLOAD_PROGRESS_END;
      });
      stopFirmwareApplyProgress();
      firmwareApplyTimer = setInterval(() => {
        const elapsed = Date.now() - applyStart;
        if (elapsed > FIRMWARE_APPLY_TIMEOUT_MS) {
          console.error('Controller did not come back after a firmware update');
          stopFirmwareApplyProgress();
          set((state) => {
            state.updating = false;
            state.applyingUpdate = false;
            state.updatePercentage = 0;
            state.updateError = 'noReconnect';
          });
          return;
        }
        set((state) => {
          state.updatePercentage =
            FIRMWARE_UPLOAD_PROGRESS_END +
            (99 - FIRMWARE_UPLOAD_PROGRESS_END) * (1 - Math.exp(-elapsed / applyEstimateMs));
        });
      }, FIRMWARE_APPLY_PROGRESS_INTERVAL_MS);
    },
    connect: async () => {
      if (WebUsbConfigDevice.isSupported()) {
        let usbDevice: USBDevice;
        try {
          usbDevice = await navigator.usb.requestDevice({ filters: [SANTROLLER_FILTER] });
        } catch (e) {
          // the user closed the device picker
          console.log(e);
          return;
        }
        await get().connectWebUsb(usbDevice);
        return;
      }
      if (!navigator.hid) {
        return;
      }
      const devices = await navigator.hid.requestDevice({
        filters: [
          { vendorId: 0x1209, productId: 0x2882, usagePage: 0xff00 },
          { vendorId: 0x1209, productId: 0x2883, usagePage: 0xff00 },
          // A Santroller that is only a microphone looks like a Logitech USB Microphone, which has no
          // HID interface of its own
          { vendorId: 0x046d, productId: 0x0a03, usagePage: 0xff00 },
        ],
      });
      if (devices.length) {
        await get().connectDevice(devices[0]);
      }
    },
    connectWebUsb: async (device: USBDevice) => {
      set((state) => {
        state.webUsbFirmwareTooOld = false;
      });
      const usbDevice = new WebUsbConfigDevice(device);
      try {
        await usbDevice.open();
      } catch (e) {
        if (e instanceof WebUsbUnsupportedFirmwareError) {
          set((state) => {
            state.webUsbFirmwareTooOld = true;
          });
          return;
        }
        throw e;
      }
      await get().connectDevice(usbDevice as unknown as HIDDevice);
    },
    reconnectWebUsb: async (picked?: USBDevice) => {
      let usbDevice: USBDevice;
      try {
        usbDevice = picked ?? (await navigator.usb.requestDevice({ filters: [SANTROLLER_FILTER] }));
      } catch (e) {
        // the user closed the device picker, they can try again
        console.log(e);
        return;
      }
      const device = new WebUsbConfigDevice(usbDevice);
      try {
        await device.open();
      } catch (e) {
        // back in a mode without the config interface, which stalls the config requests
        console.log('WebUSB reconnect failed', e);
        set((state) => {
          state.webUsbReconnectNeeded = false;
          state.waitingForReload = false;
          state.connected = false;
          state.reloadLost = true;
        });
        return;
      }
      if (get().hidDevice) {
        await device.close();
        return;
      }
      // Picking a different controller has to read its config, not give it the one that was here
      if (!couldBeConfiguredController(device as unknown as HIDDevice)) {
        await get().connectDevice(device as unknown as HIDDevice);
        return;
      }
      await get().reconnect(device as unknown as HIDDevice);
    },
    connectBluetooth: async () => {
      if (!BluetoothConfigDevice.isSupported()) {
        return;
      }
      let bluetoothDevice: BluetoothConfigDevice;
      try {
        bluetoothDevice = await BluetoothConfigDevice.request();
      } catch (e) {
        // the user closed the device picker
        console.log(e);
        return;
      }
      bluetoothDevice.addEventListener('disconnect', () => onBluetoothDisconnect(bluetoothDevice));
      await get().connectDevice(bluetoothDevice as unknown as HIDDevice);
    },
    connectDevice: async (device: HIDDevice, attempt = 1) => {
      const id = ++connectAttemptId;
      stopReloadReconnectTimer();
      stopInUseRetryTimer();
      // The disconnect handlers only look at hidDevice, which isn't set until the config is read, so
      // a controller that goes away before then has to be dealt with here. Returns whether it did
      const recoverIfLost = async () => {
        await delay(DISCONNECT_SETTLE_MS);
        if (id !== connectAttemptId) {
          return true;
        }
        if (device.opened) {
          return false;
        }
        device.removeEventListener('inputreport', get().onReport);
        const current = get().hidDevice;
        if (current && current !== device) {
          return true;
        }
        stopKeepaliveTimer(get().keepaliveTimeout);
        // Not waitingForReload, as reconnecting that way would keep the config that was here before
        // instead of reading this controller's
        set((state) => {
          state.hidDevice = undefined;
          state.connected = false;
          state.waitingForReload = false;
          state.keepaliveTimeout = undefined;
          state.hung = false;
          state.hungOnConnect = false;
          state.configLoadError = null;
          state.unreadableConfig = null;
        });
        if (device instanceof WebUsbConfigDevice || device instanceof BluetoothConfigDevice) {
          return true;
        }
        const returned = attempt < CONNECT_ATTEMPTS ? await waitForHidArrival(id) : undefined;
        if (id !== connectAttemptId || get().hidDevice) {
          return true;
        }
        if (returned) {
          try {
            await get().connectDevice(returned, attempt + 1);
            return true;
          } catch (e) {
            console.error('Failed to open the controller after it came back', e);
          }
        }
        set((state) => {
          state.reloadLost = true;
        });
        return true;
      };
      set((state) => {
        state.uf2Required = true;
      });
      if (!device.opened) {
        await device.open();
      }
      device.addEventListener('inputreport', get().onReport);
      try {
        const {
          version: firmwareVersion,
          build: firmwareBuild,
          latest,
          newer: firmwareNewer,
        } = await checkFirmwareVersion(device);
        set((state) => {
          state.uf2Required = needsUf2BeforeOta(firmwareBuild);
        });
        const { activeProfiles, deferredMode } = await readActiveProfiles(device);
        let deviceType = 'pico_w';
        try {
          const deviceTypeData = await receiveFeatureReport(device, proto.ReportId.ReportIdGetType);
          deviceType = String.fromCharCode
            .apply(null, Array.from(new Uint8Array(deviceTypeData.buffer.slice(1))))
            .trim()
            .replaceAll('\0', '');
        } catch (e) {
          console.log(e);
        }
        let unreadableConfig: UnreadableConfig | null = null;
        let boardState: Partial<ConfigState> = {};
        try {
          // The seller branding is left out, as it can be most of the config. It follows once
          // everything else is up (loadBranding)
          const skipBranding = supportsConfigSeek(firmwareBuild);
          const current = await readConfigWithRetry(device, false, skipBranding);
          const { info } = current;
          // Only the main config counts: the device keeps its aux block (pairings, toggle states)
          // itself and writes it to flash a moment after it changes, so the two can differ for a
          // while (eg just after rebooting from a firmware update) with nothing for the user to save
          const dataMain = current.main;
          let dataSaved: Uint8Array;
          let savedBranding = current.branding;
          try {
            const saved = await readConfigWithRetry(device, true, skipBranding);
            dataSaved = saved.main;
            savedBranding = saved.branding;
          } catch (e) {
            console.error('Failed to get saved config data', e);
            // If fetching the saved config data fails, fall back to using the current config data.
            dataSaved = dataMain;
          }
          const flashTooSmallForOta = !!info.flashTooSmallForOta;
          // What the board says about itself, which is good even if its config can't be decoded
          boardState = {
            type: deviceType,
            gpioCount: info.gpioCount || 30,
            latest,
            firmwareNewer,
            missingStaticFirmware: !!info.missingStaticFirmware,
            radioFirmwareVersion: info.radioFirmwareVersion ?? null,
            // A board that can't take OTA only needs the UF2 when there's something to update to
            uf2Required:
              needsUf2BeforeOta(firmwareBuild, deviceType) || (flashTooSmallForOta && !latest),
            flashTooSmallForOta,
            streamedFirmwareUpload: !!info.streamedFirmwareUpload,
            rpcs3ModeCommand: !!info.rpcs3ModeCommand,
          };
          unreadableConfig = {
            main: dataMain,
            savedMain: dataSaved,
            auxSize: current.aux.length,
          };
          const config = proto.Config.decode(current.main);
          const aux = proto.AuxConfigBlock.decode(current.aux, info.auxSize);
          const timeout = startKeepaliveTimer(() => get().sendKeepAlive(), KEEPALIVE_INTERVAL_MS);
          const fresh = InitState(config, aux);
          set(
            (old) => ({
              ...old,
              ...fresh,
              seller: old.seller,
              sellerCheck: old.sellerCheck,
              loggingIn: old.loggingIn,
              loginError: old.loginError,
              connected: true,
              hung: false,
              hungOnConnect: false,
              configLoadError: null,
              updating: false,
              hidDevice: device,
              crc: info.dataCrc,
              ...boardState,
              firmwareVersion,
              firmwareBuild,
              updateError: undefined,
              keepaliveTimeout: timeout,
              activeProfiles,
              deferredMode,
              savedConfig: dataSaved,
              configModified: fresh.configModified || !equals(dataSaved, dataMain),
            }),
            true
          );
          void rememberController(device);
          await device.sendFeatureReport(proto.ReportId.ReportIdLoaded, new Uint8Array([0]));
          if (current.branding) {
            get().loadBranding(device, current.branding, savedBranding);
          }
          if (info.radioFirmwareVersion != null) {
            fetchBundledRadioFirmware().then((image) => {
              const version = image ? radioFirmwareVersionOf(image) : null;
              set((state) => {
                state.bundledRadioFirmwareVersion = version;
              });
            });
          }
          // The firmware reads slot ids from the config, and numbers a config saved without them
          // as best it can, which gets profiles with several lists wrong. So one is saved straight
          // away, along with whatever was repaired on load (there are no edits yet)
          if (lacksSlotIds(proto.Config.decode(dataSaved))) {
            try {
              await get().commitConfig();
            } catch (e) {
              console.error('Failed to save slot ids', e);
            }
          } else if (fresh.configModified) {
            // A config repaired on load only reaches the device once it's sent, so send it to the
            // live config, flash keeps the old one until it's saved
            await get().saveConfig(true);
          }
        } catch (e) {
          const inUse = e instanceof ConfigInUseError;
          console.error('Failed to load config on connect', e);
          if (!inUse && (await recoverIfLost())) {
            return;
          }
          set(
            (old) => ({
              ...old,
              ...boardState,
              connected: true,
              hidDevice: device,
              firmwareVersion,
              firmwareBuild,
              crc: 0,
              unreadableConfig,
              // Anything from the last controller connected mustn't end up on this one, if its config
              // gets replaced
              ...(unreadableConfig
                ? { savedConfig: new Uint8Array(), bluetoothStates: [], tlvEntries: [] }
                : {}),
              configLoadError: inUse ? 'inUse' : 'failed',
              configLoadErrorMessage: e instanceof Error ? e.message : String(e),
            }),
            true
          );
          if (inUse) {
            // Open it as soon as the other configurator lets go
            inUseRetryTimer = setTimeout(() => {
              inUseRetryTimer = undefined;
              const current = get();
              if (current.hidDevice === device && current.configLoadError === 'inUse') {
                current.connectDevice(device);
              }
            }, IN_USE_RETRY_MS);
          }
        }
      } catch (e) {
        if (e instanceof HidResponseTimeoutError) {
          set(
            (old) => ({
              ...old,
              connected: true,
              hung: true,
              hungOnConnect: true,
              hidDevice: device,
              crc: 0,
            }),
            true
          );
        } else {
          console.error('Failed to connect', e);
          if (await recoverIfLost()) {
            return;
          }
          device.removeEventListener('inputreport', get().onReport);
          if (device.opened) {
            await device.close();
          }
        }
      }
    },
  }))
);

type ConfigStoreState = ConfigState & Actions;

// Lets a subtree read from its own store instead of the real one, so demos can render the real
// editors with example data without touching the controller's state
export const ConfigStoreContext = createContext<StoreApi<ConfigStoreState> | null>(null);

function useScopedConfigStore(): ConfigStoreState;
function useScopedConfigStore<U>(selector: (state: ConfigStoreState) => U): U;
function useScopedConfigStore<U>(selector?: (state: ConfigStoreState) => U) {
  const scoped = useContext(ConfigStoreContext);
  return useStore(scoped ?? configStore, selector as (state: ConfigStoreState) => U);
}

// Outside React (getState / setState) there is no context, so those always use the real store
export const useConfigStore = Object.assign(useScopedConfigStore, {
  getState: configStore.getState,
  setState: configStore.setState,
  subscribe: configStore.subscribe,
  getInitialState: configStore.getInitialState,
});

// Inputs on a device that holds an input (a drum kit's pad, a single input) read as what it holds
setHeldInputResolver((input) => {
  const devices = configStore.getState().deviceStatus;
  if (input.singleInput) {
    return devices[input.singleInput.deviceid]?.device.singleInput?.input;
  }
  if (input.drumKit) {
    const { deviceid, pad } = input.drumKit;
    return devices[deviceid]?.device.drumKit?.pads?.find((p) => p.id === pad)?.input;
  }
  return undefined;
});

// Sends a firmware image over the config interface: the app (which the controller then reboots to apply)
// or the radio firmware area (which it writes in place)
async function uploadFirmwareImage(
  hidDevice: HIDDevice,
  updateFile: Uint8Array,
  radio: boolean,
  streamed: boolean,
  onProgress: (fraction: number) => void
) {
  const fastFirmwareUploadReports = findFastFirmwareUploadReports(hidDevice);
  const firmwareInfo = proto.FirmwareUpdate.create({
    chunkOffset: 0,
    chunkSize: FIRMWARE_UPLOAD_CHUNK_SIZE,
    firmwareSize: updateFile.length,
    offset: 0,
    radioFirmware: radio ? true : null,
  });
  const firmwareInfoReport = new Uint8Array(63);
  const uploadFast = async (sendChunk: (chunk: BufferSource) => Promise<void>) => {
    firmwareInfo.chunkSize = FIRMWARE_UPLOAD_CHUNK_SIZE;
    firmwareInfo.chunkOffset = 0;
    firmwareInfo.offset = 0;
    firmwareInfoReport.fill(0);
    firmwareInfoReport.set(proto.FirmwareUpdate.encodeDelimited(firmwareInfo).ldelim().finish());
    await hidDevice.sendFeatureReport(proto.ReportId.ReportIdUpdateFirmware, firmwareInfoReport);

    const uploadReport = new Uint8Array(FIRMWARE_UPLOAD_CHUNK_SIZE);
    let offset = 0;
    while (offset < updateFile.length) {
      const blockOffset = offset % FIRMWARE_BLOCK_SIZE;
      const chunkSize = Math.min(
        FIRMWARE_UPLOAD_CHUNK_SIZE,
        FIRMWARE_BLOCK_SIZE - blockOffset,
        updateFile.length - offset
      );
      uploadReport.fill(0);
      uploadReport.set(updateFile.subarray(offset, offset + chunkSize));
      await sendChunk(uploadReport);
      offset += chunkSize;
      if (offset % FIRMWARE_BLOCK_SIZE === 0 || offset === updateFile.length) {
        onProgress(offset / updateFile.length);
      }
    }
  };
  // Over bluetooth each acknowledged write is a round trip, so stream each block as output
  // reports (written without response) and then send the firmware update info for the next
  // block. That is acknowledged once the block is written, and refused if any of it went
  // missing, in which case the block is sent again.
  const uploadStreamed = async () => {
    firmwareInfo.chunkSize = FIRMWARE_UPLOAD_CHUNK_SIZE;
    const sendInfo = async (offset: number) => {
      firmwareInfo.chunkOffset = 0;
      firmwareInfo.offset = offset;
      firmwareInfoReport.fill(0);
      firmwareInfoReport.set(proto.FirmwareUpdate.encodeDelimited(firmwareInfo).ldelim().finish());
      await hidDevice.sendFeatureReport(proto.ReportId.ReportIdUpdateFirmware, firmwareInfoReport);
    };
    // Web Bluetooth writes the characteristic itself, it's only WebHID that goes through uhid
    const needsBarriers = !(hidDevice instanceof BluetoothConfigDevice);
    let sinceBarrier = 0;
    const barrier = () =>
      hidDevice.sendFeatureReport(proto.ReportId.ReportIdKeepalive, new Uint8Array([0]));
    await sendInfo(0);
    const uploadReport = new Uint8Array(FIRMWARE_UPLOAD_CHUNK_SIZE);
    for (let block = 0; block < updateFile.length; block += FIRMWARE_BLOCK_SIZE) {
      const blockEnd = Math.min(block + FIRMWARE_BLOCK_SIZE, updateFile.length);
      for (let attempt = 1; ; attempt++) {
        for (let offset = block; offset < blockEnd; offset += FIRMWARE_UPLOAD_CHUNK_SIZE) {
          uploadReport.fill(0);
          uploadReport.set(
            updateFile.subarray(offset, Math.min(offset + FIRMWARE_UPLOAD_CHUNK_SIZE, blockEnd))
          );
          await hidDevice.sendReport(proto.ReportId.ReportIdUploadFirmware, uploadReport);
          if (needsBarriers && ++sinceBarrier >= FIRMWARE_STREAMED_REPORTS_PER_BARRIER) {
            sinceBarrier = 0;
            await barrier();
          }
        }
        // the last block finishes the upload (an app update then reboots to apply it)
        if (blockEnd === updateFile.length) {
          if (needsBarriers && sinceBarrier > 0) {
            // A radio update answers this once it's written. An app update may already be rebooting
            await barrier().catch(() => undefined);
          }
          break;
        }
        try {
          await sendInfo(blockEnd);
          break;
        } catch (e) {
          if (attempt >= FIRMWARE_STREAMED_BLOCK_ATTEMPTS) {
            throw e;
          }
          console.warn(`Firmware block at ${block} didn't arrive, sending it again`, e);
          // back to the start of the block
          await sendInfo(block);
        }
      }
      onProgress(blockEnd / updateFile.length);
    }
  };
  if (streamed) {
    await uploadStreamed();
  } else if (
    fastFirmwareUploadReports.featureReport &&
    reportByteLength(fastFirmwareUploadReports.featureReport) === FIRMWARE_UPLOAD_CHUNK_SIZE
  ) {
    await uploadFast((chunk) =>
      hidDevice.sendFeatureReport(proto.ReportId.ReportIdUploadFirmware, chunk)
    );
  } else if (fastFirmwareUploadReports.outputReport) {
    await uploadFast((chunk) => hidDevice.sendReport(proto.ReportId.ReportIdUploadFirmware, chunk));
  } else {
    throw new Error('Firmware does not advertise supported fast OTA upload reports');
  }
}

async function readConfigInfo(device: HIDDevice, saved: boolean) {
  const infoData = await receiveFeatureReport(
    device,
    saved ? proto.ReportId.ReportIdConfigInfoSaved : proto.ReportId.ReportIdConfigInfo
  );
  const infoBytes = withoutPadding(
    new Uint8Array(infoData.buffer, infoData.byteOffset + 1, infoData.byteLength - 1)
  );
  let info: proto.ConfigInfo;
  try {
    info = proto.ConfigInfo.decode(infoBytes);
  } catch (e) {
    throw new ConfigReadError(
      `${saved ? 'saved' : 'current'} config info was unreadable (${infoBytes.length} bytes: ${hexBytes(infoBytes)}): ${e}`
    );
  }
  return info;
}

// The config stream has one read position, so only one read goes at a time
let configStreamQueue: Promise<unknown> = Promise.resolve();
function withConfigStream<T>(fn: () => Promise<T>): Promise<T> {
  const run = configStreamQueue.then(fn, fn);
  configStreamQueue = run.catch(() => undefined);
  return run;
}

function configStreamIo(device: HIDDevice, saved: boolean): ConfigStreamIo {
  return {
    readInfo: async () => {
      const info = await readConfigInfo(device, saved);
      if (info.inUseByOtherTool) {
        throw new ConfigInUseError('the controller is open in another configurator');
      }
      if (info.magic >>> 0 !== magic) {
        console.log('magic didnt match!');
      }
      return info;
    },
    readChunk: async () => {
      const slice = await receiveFeatureReport(device, proto.ReportId.ReportIdConfig);
      return new Uint8Array(slice.buffer, slice.byteOffset + 1, slice.byteLength - 1);
    },
    seek: (offset: number) => sendCommand(device, { seekConfig: { offset } }),
  };
}

// The branding read in the background after connecting, which anything sending the config waits for
let brandingLoad: Promise<void> | null = null;
async function waitForBranding() {
  while (brandingLoad) {
    await brandingLoad;
  }
}

async function sendCommand(device: HIDDevice, command: proto.ICommand) {
  const encoded = proto.Command.encode(proto.Command.create(command)).ldelim().finish();
  const out = new ArrayBuffer(63);
  new Uint8Array(out).set(encoded);
  await device.sendFeatureReport(proto.ReportId.ReportIdCommand, out);
}

// Reading the config info again restarts the stream from the beginning. Leaving the branding out
// is only tried once: if it went wrong, the firmware may not have seeked
async function readConfigWithRetry(
  device: HIDDevice,
  saved: boolean,
  skipBranding = false
): Promise<ConfigStreamResult> {
  return withConfigStream(async () => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await readConfigStream(
          configStreamIo(device, saved),
          skipBranding && attempt === 1,
          saved ? 'saved' : 'current'
        );
      } catch (e) {
        const retry = e instanceof ConfigReadError || e instanceof ConfigStreamError;
        if (!retry || attempt >= CONFIG_READ_ATTEMPTS) {
          throw e;
        }
        console.warn(`${(e as Error).message}, reading it again`);
      }
    }
  });
}

async function fetchConfigDataWithRetry(device: HIDDevice, saved: boolean) {
  const { info, main, aux } = await readConfigWithRetry(device, saved);
  const data = new Uint8Array(main.length + aux.length);
  data.set(main);
  data.set(aux, main.length);
  return { data, info };
}

async function fetchBranding(
  device: HIDDevice,
  saved: boolean,
  branding: PendingBranding
): Promise<Uint8Array> {
  const cached = cachedBrandingEntry(branding);
  if (cached) {
    return cached;
  }
  const entry = await withConfigStream(async () => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await readBrandingEntry(configStreamIo(device, saved), branding);
      } catch (e) {
        const retry = e instanceof ConfigReadError || e instanceof ConfigStreamError;
        if (!retry || attempt >= CONFIG_READ_ATTEMPTS) {
          throw e;
        }
        console.warn(`${(e as Error).message}, reading it again`);
      }
    }
  });
  cacheBrandingEntry(entry);
  return entry;
}

const BLUETOOTH_RECONNECT_ATTEMPTS = 15;
const BLUETOOTH_RECONNECT_DELAY_MS = 2000;

// Bluetooth has no connect events like WebHID, so when the controller reboots (e.g. after saving)
// keep trying to reconnect to it ourselves
async function onBluetoothDisconnect(device: BluetoothConfigDevice) {
  const store = useConfigStore.getState();
  if (store.hidDevice !== (device as unknown as HIDDevice)) {
    return;
  }
  await store.disconnect();
  for (
    let i = 0;
    i < BLUETOOTH_RECONNECT_ATTEMPTS && useConfigStore.getState().waitingForReload;
    i++
  ) {
    await new Promise((resolve) => setTimeout(resolve, BLUETOOTH_RECONNECT_DELAY_MS));
    try {
      await device.open();
      if (!useConfigStore.getState().hidDevice) {
        await useConfigStore.getState().reconnect(device as unknown as HIDDevice);
      }
      return;
    } catch (e) {
      console.log('Bluetooth reconnect failed, retrying', e);
    }
  }
}

// A reload the controller started itself, like a profile loading when a Wii guitar is plugged in, can
// re-enumerate it while nobody is clicking anything. Not every WebHID says when it comes back (the
// Firefox polyfill can miss the connect), so while waiting for it look for it ourselves as well
const HID_RECONNECT_POLL_MS = 500;
let hidReconnectTimer: ReturnType<typeof setTimeout> | undefined;
// The event and the poll can both find it, and only one of them gets to open it
let hidReconnecting = false;

async function tryHidReconnect(device: HIDDevice) {
  const state = useConfigStore.getState();
  if (
    hidReconnecting ||
    !state.waitingForReload ||
    state.hidDevice ||
    device.collections[0]?.usagePage !== 0xff00 ||
    !couldBeConfiguredController(device)
  ) {
    return false;
  }
  hidReconnecting = true;
  try {
    await useConfigStore.getState().reconnect(device);
    return true;
  } catch (err) {
    // not ready yet, try again on the next poll
    console.log('WebHID reconnect failed', err);
    return false;
  } finally {
    hidReconnecting = false;
  }
}

function pollHidReconnect() {
  if (hidReconnectTimer) {
    clearTimeout(hidReconnectTimer);
  }
  hidReconnectTimer = setTimeout(async () => {
    hidReconnectTimer = undefined;
    const state = useConfigStore.getState();
    // back, or the reload gave up on it
    if (!state.waitingForReload || state.hidDevice || !navigator.hid) {
      return;
    }
    for (const device of await navigator.hid.getDevices()) {
      if (!device.opened && (await tryHidReconnect(device))) {
        return;
      }
    }
    pollHidReconnect();
  }, HID_RECONNECT_POLL_MS);
}

const disconnect = async (e: any) => {
  if (useConfigStore.getState().hidDevice === e.device) {
    await useConfigStore.getState().disconnect();
    if (useConfigStore.getState().waitingForReload) {
      pollHidReconnect();
    }
  }
};
const connect = (e: any) => {
  if (e.device.collections[0]?.usagePage === 0xff00) {
    lastHidArrival = { device: e.device, id: connectAttemptId };
  }
  void tryHidReconnect(e.device);
};
if (navigator.hid) {
  navigator.hid.addEventListener('disconnect', disconnect);
  navigator.hid.addEventListener('connect', connect);
}

// The same for a controller configured over WebUSB. Its USBDevice is a new one each time it enumerates
// Chrome on Android doesn't reliably say when the controller comes back, and its connect event can arrive
// before the disconnect has been dealt with, so while waiting for a reload look for it ourselves as well
const WEBUSB_RECONNECT_POLL_MS = 500;
let webUsbReconnectTimer: ReturnType<typeof setTimeout> | undefined;
// The event and the poll can both find it, and only one of them gets to open it
let webUsbReconnecting = false;

async function tryWebUsbReconnect(usbDevice: USBDevice) {
  const state = useConfigStore.getState();
  if (
    webUsbReconnecting ||
    !state.waitingForReload ||
    state.hidDevice ||
    !WebUsbConfigDevice.matches(usbDevice)
  ) {
    return false;
  }
  webUsbReconnecting = true;
  try {
    const device = new WebUsbConfigDevice(usbDevice);
    try {
      await device.open();
    } catch (err) {
      // not ready yet, or back in a mode without the config interface, which stalls the config requests
      console.log('WebUSB reconnect failed', err);
      return false;
    }
    if (
      useConfigStore.getState().hidDevice ||
      !couldBeConfiguredController(device as unknown as HIDDevice)
    ) {
      await device.close();
      return false;
    }
    await useConfigStore.getState().reconnect(device as unknown as HIDDevice);
    return true;
  } finally {
    webUsbReconnecting = false;
  }
}

function pollWebUsbReconnect() {
  if (webUsbReconnectTimer) {
    clearTimeout(webUsbReconnectTimer);
  }
  webUsbReconnectTimer = setTimeout(async () => {
    webUsbReconnectTimer = undefined;
    const state = useConfigStore.getState();
    // back, or the reload gave up on it
    if (!state.waitingForReload || state.hidDevice) {
      return;
    }
    for (const usbDevice of await navigator.usb.getDevices()) {
      if (!usbDevice.opened && (await tryWebUsbReconnect(usbDevice))) {
        return;
      }
    }
    pollWebUsbReconnect();
  }, WEBUSB_RECONNECT_POLL_MS);
}

// The same as WebHID's connect and disconnect, for a controller configured over WebUSB. Its USBDevice is a new
// one each time it enumerates
const usbDisconnect = async (e: USBConnectionEvent) => {
  const device = useConfigStore.getState().hidDevice as unknown;
  if (device instanceof WebUsbConfigDevice && device.device === e.device) {
    await useConfigStore.getState().disconnect();
    if (useConfigStore.getState().waitingForReload) {
      pollWebUsbReconnect();
    }
  }
};
const usbConnect = async (e: USBConnectionEvent) => {
  await tryWebUsbReconnect(e.device);
};
if (WebUsbConfigDevice.isSupported()) {
  navigator.usb.addEventListener('disconnect', usbDisconnect);
  navigator.usb.addEventListener('connect', usbConnect);
}

// make sure we disconnect from the device when using HMR in development. Only when this module is
// replaced, as any other update would remove the listeners without this module adding them back
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    stopReloadReconnectTimer();
    useConfigStore.setState((old) => ({ ...old, waitingForReload: false }));
    useConfigStore.getState().disconnect();
    navigator.hid?.removeEventListener('disconnect', disconnect);
    navigator.hid?.removeEventListener('connect', connect);
    navigator.usb?.removeEventListener('disconnect', usbDisconnect);
    navigator.usb?.removeEventListener('connect', usbConnect);
    if (webUsbReconnectTimer) {
      clearTimeout(webUsbReconnectTimer);
    }
    if (hidReconnectTimer) {
      clearTimeout(hidReconnectTimer);
    }
  });
}
useConfigStore.getState().checkLogin();
function* range(start: number, stop: number, step: number = 1) {
  let calcStop = stop;
  let calcStart = start;
  if (calcStop === null) {
    // one param defined
    calcStop = start;
    calcStart = 0;
  }

  for (let i = calcStart; step > 0 ? i < calcStop : i > calcStop; i += step) {
    yield i;
  }
}

export interface ConfigUf2Input {
  buffer: Uint8Array;
  mainLen: number;
  auxLen: number;
}

/** Downloads the firmware UF2 with this config written into it */
export async function buildUf2FromConfig(pico2: boolean, input: ConfigUf2Input) {
  const outUf2 = await buildConfigUf2(pico2, input);
  const blob = new Blob([outUf2.buffer], { type: 'application/octet-stream' });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = 'santroller.uf2';
  link.href = blobUrl;
  // in the page, so the desktop app sees the click too
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/** The firmware UF2 with this config written into it, for downloading or flashing directly */
export async function buildConfigUf2(pico2: boolean, { buffer, mainLen, auxLen }: ConfigUf2Input) {
  const board = pico2 ? 'pico2' : 'pico1';
  const [uf2Response, layoutResponse] = await Promise.all([
    fetch(`/santroller_${board}.uf2`, { cache: 'no-cache' }),
    fetch(`/santroller_${board}_layout.json`, { cache: 'no-cache' }),
  ]);
  if (!layoutResponse.ok) {
    throw new Uf2BuildError('layoutMissing', `No firmware layout for ${board}`);
  }
  const layout = parseFirmwareLayout(await layoutResponse.json().catch(() => null));
  const uf2File = new Uint8Array(await uf2Response.arrayBuffer());
  const crc = new CRC32().calculate(buffer);

  const infoBuffer = new Uint8Array(24);
  const dataView = new DataView(infoBuffer.buffer);
  dataView.setUint32(0, buffer.length, true);
  dataView.setUint32(4, crc, true);
  dataView.setUint32(8, mainLen, true);
  dataView.setUint32(12, auxLen, true);
  dataView.setUint32(16, magic, true);
  dataView.setUint32(20, 0, true);
  const sectorSize = 4 * 1024;
  const blockSize = 256;
  const uf2BlockSize = 512;
  const rawSize = buffer.length + infoBuffer.length;
  const eepromAddr = configFlashAddress(layout, rawSize);
  const outBuffer = new Uint8Array(Math.ceil(rawSize / blockSize) * blockSize);
  const padding = outBuffer.length - rawSize;
  outBuffer.set(buffer, padding);
  outBuffer.set(infoBuffer, padding + buffer.length);
  const blockCount = Math.ceil(outBuffer.length / blockSize);
  const firstBlock = decodeBlock(uf2File.slice(0, uf2BlockSize));
  let blocks: UF2BlockData[] = [];
  for (let i = 0; i < firstBlock.totalBlocks; i++) {
    blocks.push(decodeBlock(uf2File.slice(i * 512, (i + 1) * 512)));
  }
  for (let i = 0; i < blockCount; i++) {
    blocks.push({
      flags: firstBlock.flags,
      flashAddress: eepromAddr + i * blockSize,
      payload: outBuffer.slice(i * blockSize, (i + 1) * blockSize),
      blockNumber: 0,
      totalBlocks: 0,
      boardFamily: firstBlock.boardFamily,
    });
  }
  const blockMap = new Set<number>(blocks.map((x) => x.flashAddress));
  const sectorMap = new Set([...blockMap].map((b) => Math.floor(b / sectorSize) * sectorSize));
  const blocksToFill = new Set<number>(
    [...sectorMap]
      .flatMap((x) => Array.from(range(x, x + sectorSize, blockSize)))
      .filter((x) => !blockMap.has(x))
  );
  blocks.push(
    ...Array.from(blocksToFill).map((x) => ({
      flags: firstBlock.flags,
      flashAddress: x,
      payload: new Uint8Array(256),
      blockNumber: 0,
      totalBlocks: 0,
      boardFamily: firstBlock.boardFamily,
    }))
  );
  blocks.sort((x, y) => x.flashAddress - y.flashAddress);
  blocks = blocks.map((x, i) => ({ ...x, blockNumber: i, totalBlocks: blocks.length }));
  const outUf2 = new Uint8Array(blocks.length * uf2BlockSize);
  let i = 0;
  for (const block of blocks) {
    encodeBlock(block, outUf2, i * 512);
    i++;
  }
  return outUf2;
}
export async function buildUf2FromJson(file: File | null, pico2: boolean) {
  try {
    const data = JSON.parse((await file?.text()) ?? '');
    const config = proto.Config.fromObject(data.config);
    const aux = proto.AuxConfigBlock.fromObject(data.aux);
    const bufferMain = encodeMainConfig(config);
    // Older exports still have them
    const bufferAux = proto.AuxConfigBlock.encode(withoutPairings(aux)).finish();
    const buffer: Uint8Array = new Uint8Array(bufferMain.length + bufferAux.length);
    buffer.set(bufferMain, 0);
    buffer.set(bufferAux, bufferMain.length);
    await buildUf2FromConfig(pico2, {
      buffer,
      mainLen: bufferMain.length,
      auxLen: bufferAux.length,
    });
  } catch (e) {
    console.log(e);
  }
}
