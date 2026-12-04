import { GuideSource } from '../types';
import { UsbHubIntroStep, UsbHubPortsStep, UsbHubWiringStep } from './usbHubGuideSteps';

export const USB_HUB_GUIDE: GuideSource = {
  id: 'usb-hub',
  category: 'adapters',
  steps: [
    { id: 'hub-intro', render: UsbHubIntroStep },
    { id: 'hub-wiring', render: UsbHubWiringStep },
    { id: 'hub-ports', render: UsbHubPortsStep },
  ],
};
