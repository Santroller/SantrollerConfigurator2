import { useEffect, useState } from 'react';
import { Modal, ModalProps } from '@mantine/core';

// A Modal that is only mounted while it's open (and closing). A closed Mantine Modal still renders its
// portal and transitions every time its parent does, which adds up when every card in a long list
// has its own.
export function LazyModal({ opened, onExitTransitionEnd, ...props }: ModalProps) {
  const [mounted, setMounted] = useState(false);
  // Mounted closed first and opened a frame later, as a Modal mounted open skips its opening
  // transition. Opening it from an effect isn't enough: the Modal's portal mounts its content in a
  // layout effect, and React renders that together with an update from the same commit's effects,
  // so the content's first render would already be open.
  const [shown, setShown] = useState(false);
  if (opened && !mounted) {
    setMounted(true);
  } else if (!opened && mounted && !shown) {
    // Closed again before it ever opened, so there's no closing transition to wait for
    setMounted(false);
  }
  useEffect(() => {
    if (!mounted) {
      setShown(false);
      return undefined;
    }
    const frame = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(frame);
  }, [mounted]);
  if (!mounted) {
    return null;
  }
  return (
    <Modal
      {...props}
      opened={opened && shown}
      onExitTransitionEnd={() => {
        setMounted(false);
        onExitTransitionEnd?.();
      }}
    />
  );
}
