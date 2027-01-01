import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { IconAlertTriangle, IconGripVertical } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Box, Checkbox, Drawer, Image, Text, UnstyledButton } from '@mantine/core';
import classes from './ListRow.module.css';

// The props a list gives each of its rows
export type ListRowState = {
  active: boolean;
  onOpen: () => void;
  // Left out where rows can't be selected or moved
  selected?: boolean;
  onSelect?: (selected: boolean) => void;
  // Faded, where a dragged group will land
  placeholder?: boolean;
};

// An item in a list with an editor beside it. Picking it opens its editor.
export function ListRow({
  idx,
  img,
  title,
  children,
  warning = false,
  faded = false,
  state,
  action,
  active,
  onOpen,
  selected = false,
  onSelect,
  placeholder = false,
}: ListRowState & {
  idx: number;
  img: string;
  title: string;
  // Shown under the title
  children?: React.ReactNode;
  // Whether the editor has a warning to show
  warning?: boolean;
  faded?: boolean;
  // Shown at the end of the row
  state?: React.ReactNode;
  // A control of its own, past the part that opens the editor
  action?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isSorting,
  } = useSortable({ id: idx });
  return (
    <div
      ref={setNodeRef}
      className={classes.row}
      data-active={active || undefined}
      style={{
        transform: CSS.Translate.toString(transform),
        transition: isSorting ? transition : '',
        opacity: placeholder ? 0.4 : faded ? 0.6 : undefined,
      }}
    >
      {onSelect && (
        <>
          <div
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={t('selection.move', { name: title })}
            style={{ cursor: 'grab', display: 'flex', touchAction: 'none' }}
          >
            <IconGripVertical size={16} stroke={1.5} />
          </div>
          <Checkbox
            size="xs"
            aria-label={t('selection.select')}
            // The default outline barely shows on a dark page
            styles={{ input: { borderColor: 'var(--mantine-color-dimmed)' } }}
            checked={selected}
            onChange={(e) => onSelect(e.currentTarget.checked)}
          />
        </>
      )}
      <UnstyledButton
        className={classes.button}
        aria-current={active || undefined}
        onClick={onOpen}
      >
        <Image src={img} className={classes.icon} alt="" fallbackSrc="/Icons/Generic.png" />
        <Box miw={0} style={{ flex: 1 }}>
          <Text size="sm" fw={600} truncate title={title}>
            {title} {/* Warnings on other items refer to them by number */}
            <Text span size="xs" c="dimmed">
              #{idx + 1}
            </Text>
          </Text>
          {children}
        </Box>
        {warning && (
          <IconAlertTriangle
            size={16}
            color="var(--mantine-color-orange-6)"
            style={{ flexShrink: 0 }}
            aria-label={t('main.needs_attention')}
          />
        )}
        {state}
      </UnstyledButton>
      {action}
    </div>
  );
}

// A list and the editor for the item picked in it: beside it, or sliding over it where there's no room
export function ListWithEditor({
  split,
  editor,
  editorTitle,
  opened,
  onClose,
  children,
}: {
  split: boolean;
  editor: React.ReactNode;
  // Both only for the editor that slides over
  editorTitle: string;
  opened: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (split) {
    return (
      <div className={classes.split}>
        <div>{children}</div>
        <div className={classes.editor}>{editor}</div>
      </div>
    );
  }
  return (
    <>
      {children}
      <Drawer
        opened={opened && !!editor}
        onClose={onClose}
        position="right"
        size="lg"
        title={editorTitle}
      >
        {editor}
      </Drawer>
    </>
  );
}
