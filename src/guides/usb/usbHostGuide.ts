import { finishSteps } from '../finish/finishSteps';
import { findDriver } from '../guideConfig';
import { PLAIN_PAGE } from '../plainPage';
import { GuideSource } from '../types';
import {
  UsbHostAuthStep,
  UsbHostCheck,
  UsbHostIntroStep,
  UsbHostWiringStep,
} from './usbHostGuideSteps';
import { USB_HOST_DRIVER } from './usbHostUtils';

export const USB_HOST_GUIDE: GuideSource = {
  id: 'usb-host',
  category: 'adapters',
  page: PLAIN_PAGE,
  steps: [
    { id: 'usb-intro', render: UsbHostIntroStep },
    {
      id: 'usb-wiring',
      render: UsbHostWiringStep,
      driver: (state) => !!findDriver(state, USB_HOST_DRIVER),
    },
    { id: 'usb-auth', render: UsbHostAuthStep },
    ...finishSteps('usb-host', { check: UsbHostCheck }),
  ],
};
