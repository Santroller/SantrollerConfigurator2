import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@mantine/core';
import { SectionList } from '../components/GuideSections';
import { getLocalizedGuide } from '../registry';
import { INPUT_BEHAVIOR_GUIDE } from './inputBehaviorGuide';

// The input behaviour guide in a modal, so help doesn't take people away from what they're editing
export default function InputBehaviorHelp({
  opened,
  onClose,
  stepId,
}: {
  opened: boolean;
  onClose: () => void;
  // Opens on this section, such as the one for the kind of input being edited
  stepId?: string;
}) {
  const { t } = useTranslation();
  const [openId, setOpenId] = useState<string | null>(stepId ?? null);
  const { steps } = getLocalizedGuide(INPUT_BEHAVIOR_GUIDE, t);
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={t('inputs.input_behavior_help')}
      size="xl"
      // The link is also inside the rule and mapping editors, which are modals too
      zIndex={1000}
    >
      <SectionList steps={steps} openId={openId} onOpen={setOpenId} />
    </Modal>
  );
}
