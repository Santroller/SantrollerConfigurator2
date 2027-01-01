import { finishSteps } from '../finish/finishSteps';
import { PLAIN_PAGE } from '../plainPage';
import { GuideSource } from '../types';
import { pickedBluetoothOn } from '../wireless/wirelessSetup';
import {
  BtReceiverCheck,
  BtReceiverHardwareStep,
  BtReceiverIntroStep,
  BtReceiverPairStep,
} from './btReceiverGuideSteps';

export const BT_RECEIVER_GUIDE: GuideSource = {
  id: 'bt-receiver',
  category: 'adapters',
  page: PLAIN_PAGE,
  steps: [
    { id: 'bt-intro', render: BtReceiverIntroStep },
    {
      id: 'bt-hardware',
      render: BtReceiverHardwareStep,
      driver: pickedBluetoothOn,
    },
    { id: 'bt-pair', render: BtReceiverPairStep },
    ...finishSteps('bt-receiver', { check: BtReceiverCheck }),
  ],
};
