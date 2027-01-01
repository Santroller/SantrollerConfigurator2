import { IconCopy, IconDotsVertical, IconTrash } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { ActionIcon, Menu } from '@mantine/core';

// What can be done with a card, kept out of its header until it's asked for
export function CardActionsMenu({
  onCopy,
  onDelete,
  children,
}: {
  onCopy: () => void;
  onDelete: () => void;
  // More actions for the card, as menu items
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Menu position="bottom-end" withinPortal>
      <Menu.Target>
        <ActionIcon
          variant="subtle"
          color="gray"
          title={t('common.actions')}
          aria-label={t('common.actions')}
        >
          <IconDotsVertical size={18} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        {children}
        <Menu.Item leftSection={<IconCopy size={14} />} onClick={onCopy}>
          {t('common.duplicate')}
        </Menu.Item>
        <Menu.Item color="red" leftSection={<IconTrash size={14} />} onClick={onDelete}>
          {t('common.delete')}
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
