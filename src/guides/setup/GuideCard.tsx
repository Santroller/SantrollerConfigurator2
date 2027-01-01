import { IconArrowRight } from '@tabler/icons-react';
import { Link } from 'react-router-dom';
import { Group, Text, UnstyledButton } from '@mantine/core';
import classes from './GuideCard.module.css';

// A guide to open as a page of its own.
export function GuideCard({ title, body, to }: { title: string; body: string; to: string }) {
  return (
    <div className={classes.card}>
      <UnstyledButton component={Link} to={to} className={classes.link}>
        <Group justify="space-between" align="flex-start" gap="xs" wrap="nowrap">
          <Text size="sm" fw={600}>
            {title}
          </Text>
          <IconArrowRight size={16} className={classes.arrow} />
        </Group>
        <Text size="xs" c="dimmed">
          {body}
        </Text>
      </UnstyledButton>
    </div>
  );
}
