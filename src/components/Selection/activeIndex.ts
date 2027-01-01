import { useState } from 'react';

/** Which item stays open once the list went from `prevCount` to `count` items, other than by a reorder */
export function activeAfterResize(active: number, prevCount: number, count: number): number {
  // One more is an item added at the end, so go to it
  return count === prevCount + 1 ? count - 1 : Math.max(0, Math.min(active, count - 1));
}

/** Where the open item ended up after `order` (see groupOrder.ts), or the one in its place if it was removed */
export function activeAfterReorder(active: number, order: number[]): number {
  const at = order.indexOf(active);
  if (at !== -1) {
    return at;
  }
  const before = order.filter((old) => old < active).length;
  return Math.max(0, Math.min(before, order.length - 1));
}

/** Which item of a list has its editor open beside it */
export function useActiveIndex(count: number) {
  const [state, setState] = useState({ count, active: 0 });
  let { active } = state;
  if (state.count !== count) {
    active = activeAfterResize(active, state.count, count);
    setState({ count, active });
  }
  return {
    active,
    open: (idx: number) => setState((prev) => ({ ...prev, active: idx })),
    // Call before reordering or deleting from the list
    reorder: (order: number[]) =>
      setState((prev) => ({
        count: order.length,
        active: activeAfterReorder(prev.active, order),
      })),
  };
}
