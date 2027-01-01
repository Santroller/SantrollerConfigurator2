import { PLAIN_PAGE } from '../plainPage';
import { GuideSource } from '../types';
import {
  WirelessBatteryStep,
  WirelessBluetoothStep,
  WirelessBoardHeader,
  WirelessIntroStep,
  WirelessPowerStep,
  WirelessTestStep,
} from './wirelessGuideSteps';
import { pickedBluetoothOn, profileHasBluetoothOutput } from './wirelessSetup';

export const WIRELESS_GUIDE: GuideSource = {
  id: 'wireless',
  category: 'mods',
  page: { ...PLAIN_PAGE, header: WirelessBoardHeader },
  steps: [
    { id: 'wireless-intro', render: WirelessIntroStep },
    { id: 'wireless-battery', render: WirelessBatteryStep },
    {
      id: 'wireless-bluetooth',
      render: WirelessBluetoothStep,
      driver: (state, choices) =>
        pickedBluetoothOn(state, choices) && profileHasBluetoothOutput(state),
    },
    { id: 'wireless-power', render: WirelessPowerStep },
    { id: 'wireless-test', render: WirelessTestStep },
  ],
};
