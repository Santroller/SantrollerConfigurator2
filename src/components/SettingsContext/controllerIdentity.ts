import { BluetoothConfigDevice } from './BluetoothConfigDevice';

// Which controller the config in the tool belongs to. When it reloads it comes back as a new device, and
// taking any other Santroller for it would send that one this controller's config

// The board id. Normally only 15 of its 16 digits are in the serial, and hub ports add the port to the end
const SERIAL_ID_LENGTH = 15;

let configured:
  | {
      device: HIDDevice;
      boardId?: string;
      // What else was plugged in, for when there is no serial to go by
      others: Set<HIDDevice>;
    }
  | undefined;

// WebHID doesn't have the serial, the desktop app and WebUSB do. Some modes don't have one either
function boardIdOf(device: HIDDevice) {
  const { serialNumber } = device as HIDDevice & { serialNumber?: string };
  return serialNumber?.slice(0, SERIAL_ID_LENGTH).toUpperCase() || undefined;
}

export async function rememberController(device: HIDDevice) {
  if (configured?.device !== device) {
    configured = {
      device,
      boardId: boardIdOf(device),
      others: new Set(),
    };
  } else if (configured.boardId) {
    // The serial is enough, so there's no need to list the devices again
    return;
  }
  const remembered = configured;
  try {
    const devices = (await navigator.hid?.getDevices?.()) ?? [];
    remembered.others = new Set(devices.filter((x) => x !== device));
  } catch (e) {
    console.log('Failed to list the other controllers', e);
  }
}

export function couldBeConfiguredController(device: HIDDevice) {
  if (!configured || configured.device === device) {
    return true;
  }
  // Bluetooth reconnects to its own device
  if (configured.device instanceof BluetoothConfigDevice) {
    return false;
  }
  const boardId = boardIdOf(device);
  if (configured.boardId && boardId) {
    return configured.boardId === boardId;
  }
  return !configured.others.has(device);
}
