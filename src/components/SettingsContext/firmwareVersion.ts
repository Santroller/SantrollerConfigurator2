// The GetVersion report: the report id, the firmware's commit hash and its NUL, a zero byte, then
// the build number (little endian), which counts up with every firmware commit. Firmware from
// before build numbers stops after the zero byte, and firmware built without the git history
// reports 0, so neither has a build number.
export function parseVersionReport(report: DataView) {
  const bytes = new Uint8Array(report.buffer, report.byteOffset + 1, report.byteLength - 1);
  const end = bytes.indexOf(0);
  const version = String.fromCharCode(...bytes.subarray(0, end < 0 ? bytes.length : end))
    .trim()
    .substring(0, 8);
  let build: number | undefined;
  if (end >= 0 && bytes.length >= end + 6) {
    build =
      new DataView(bytes.buffer, bytes.byteOffset + end + 2, 4).getUint32(0, true) || undefined;
  }
  return { version, build };
}

// Whether the device has to be reflashed from a UF2 once before it can update over OTA again. This
// only goes by the installed build: anything the firmware reports about itself only arrives once the
// firmware reporting it is installed, which would take an OTA update first. Anything at MIN_OTA_BUILD
// or later got there through the UF2, so it has a current bootloader as well.
//
// Raise MIN_OTA_BUILD when an update needs something new from the firmware doing the update, or from
// a bootloader OTA updates can't replace:
// - 3439 fixed the slow generic_03h boot stage in pico_w_compat bootloaders (from 2850)
// - 3493 verifies the image's SHA-256 before installing it
// - 3521 ends the devices the update doesn't need first, as some setups hung partway through it
// - 3526 (RP2350 only) lays flash out for 2MB rather than 4MB. On boards with a 2MB chip the 4MB
//   layout's download slot wrapped around onto the running firmware, so an OTA update froze partway
//   and left the board in BOOTSEL. The bootloader holds the layout, so it takes a UF2 to move
//
// Unnumbered builds (from before build numbers, or built without the git history) can't be placed
// against it, so they need the UF2 too.
const MIN_OTA_BUILD = 3521;
const MIN_RP2350_OTA_BUILD = 3526;

// deviceType is the board the firmware reports it was built for (pico_w_compat, pico2_w_compat...).
// Before it's known, go by the stricter minimum.
export function needsUf2BeforeOta(build: number | undefined, deviceType?: string) {
  const rp2040 = deviceType !== undefined && !deviceType.startsWith('pico2');
  return build === undefined || build < (rp2040 ? MIN_OTA_BUILD : MIN_RP2350_OTA_BUILD);
}

// From this build the firmware takes SeekConfigCommand, so connecting can leave the seller branding
// out of the config read and fetch it afterwards. A build that doesn't would fail the CRC check,
// and the config is read again in full
const CONFIG_SEEK_BUILD = 3664;

export function supportsConfigSeek(build: number | undefined) {
  return build !== undefined && build >= CONFIG_SEEK_BUILD;
}
