import { describe, expect, it } from 'vitest';
import { activeAfterReorder, activeAfterResize } from './activeIndex';

describe('the open item of a list', () => {
  it('moves to an item added at the end', () => {
    expect(activeAfterResize(1, 4, 5)).toBe(4);
    expect(activeAfterResize(0, 0, 1)).toBe(0);
  });

  it('stays in range when the list is replaced', () => {
    expect(activeAfterResize(7, 10, 3)).toBe(2);
    expect(activeAfterResize(1, 10, 3)).toBe(1);
    expect(activeAfterResize(2, 3, 0)).toBe(0);
  });

  it('follows the item through a reorder', () => {
    expect(activeAfterReorder(2, [2, 0, 1])).toBe(0);
    expect(activeAfterReorder(3, [0, 2, 3])).toBe(2);
  });

  it('opens what took its place when it is deleted', () => {
    expect(activeAfterReorder(1, [0, 2, 3])).toBe(1);
    expect(activeAfterReorder(3, [0, 1, 2])).toBe(2);
    // others before it going at the same time
    expect(activeAfterReorder(3, [1, 4, 5])).toBe(1);
    expect(activeAfterReorder(0, [])).toBe(0);
  });
});
