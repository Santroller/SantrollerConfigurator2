import { PeripheralFlashStep } from '../peripheral/peripheralGuideSteps';
import { findWiredPeripheral } from '../peripheral/peripheralSetup';
import { PLAIN_PAGE } from '../plainPage';
import { GuideContext, GuideSource } from '../types';
import {
  HubHeader,
  UsbHubHostStep,
  UsbHubIntroStep,
  UsbHubPeripheralWiringStep,
  UsbHubTestStep,
  UsbHubWiringStep,
} from './usbHubGuideSteps';
import { findPeripheralUsbHost, findWiredHub, HOST_CHOICE } from './usbHubSetup';

// The secondary Pico's steps, with names of their own so they read apart from the hub's wiring.
// They only come in when it's picked above the sections
const withUsbHost = ({ choices }: GuideContext) => choices[HOST_CHOICE] === 'yes';

export const USB_HUB_GUIDE: GuideSource = {
  id: 'usb-hub',
  category: 'adapters',
  page: { ...PLAIN_PAGE, header: HubHeader },
  steps: [
    { id: 'hub-intro', render: UsbHubIntroStep },
    { id: 'hub-wiring', render: UsbHubWiringStep, driver: (state) => !!findWiredHub(state) },
    {
      id: 'periph-flash',
      render: PeripheralFlashStep,
      visible: withUsbHost,
    },
    {
      id: 'periph-wiring',
      render: UsbHubPeripheralWiringStep,
      driver: (state) => !!findWiredPeripheral(state),
      visible: withUsbHost,
    },
    {
      id: 'hub-usb-host',
      render: UsbHubHostStep,
      driver: (state) => (findPeripheralUsbHost(state)?.device.usbHost?.firstPin ?? -1) >= 0,
      visible: withUsbHost,
    },
    { id: 'hub-test', render: UsbHubTestStep },
  ],
};
