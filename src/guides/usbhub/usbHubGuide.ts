import { PeripheralFlashStep } from '../peripheral/peripheralGuideSteps';
import { GuideContext, GuideSource } from '../types';
import {
  UsbHubHostStep,
  UsbHubIntroStep,
  UsbHubPeripheralWiringStep,
  UsbHubPortsStep,
  UsbHubWiringStep,
} from './usbHubGuideSteps';
import { HOST_CHOICE } from './usbHubSetup';

// The secondary Pico's steps, with names of their own so they read apart from the hub's wiring.
// They only come in when a USB host is picked on the first step
const withUsbHost = ({ choices }: GuideContext) => choices[HOST_CHOICE] === 'yes';

export const USB_HUB_GUIDE: GuideSource = {
  id: 'usb-hub',
  category: 'adapters',
  steps: [
    { id: 'hub-intro', render: UsbHubIntroStep },
    { id: 'hub-wiring', render: UsbHubWiringStep },
    {
      id: 'periph-flash',
      render: PeripheralFlashStep,
      visible: withUsbHost,
    },
    {
      id: 'periph-wiring',
      render: UsbHubPeripheralWiringStep,
      visible: withUsbHost,
    },
    { id: 'hub-usb-host', render: UsbHubHostStep, visible: withUsbHost },
    { id: 'hub-ports', render: UsbHubPortsStep },
  ],
};
