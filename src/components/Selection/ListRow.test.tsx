// @vitest-environment jsdom
import { act } from 'react';
import { DndContext } from '@dnd-kit/core';
import { SortableContext } from '@dnd-kit/sortable';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MantineProvider } from '@mantine/core';
import { ListRow, ListWithEditor } from './ListRow';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

describe('a list with an editor beside it', () => {
  let container: HTMLElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    );
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  const render = (children: React.ReactNode) =>
    act(() =>
      root.render(
        <MantineProvider env="test">
          <DndContext>
            <SortableContext items={[0]}>{children}</SortableContext>
          </DndContext>
        </MantineProvider>
      )
    );
  const button = (text: string) =>
    Array.from(document.querySelectorAll('button')).find((x) => x.textContent?.includes(text))!;

  it('opens a row without its other controls doing so', async () => {
    const onOpen = vi.fn();
    const onTest = vi.fn();
    const onSelect = vi.fn();
    await render(
      <ListRow
        idx={0}
        img=""
        title="Player 1"
        active={false}
        onOpen={onOpen}
        onSelect={onSelect}
        action={
          <button type="button" onClick={onTest}>
            Test
          </button>
        }
      />
    );
    await act(() => button('Test').click());
    await act(() => document.querySelector<HTMLElement>('input[type="checkbox"]')!.click());
    expect(onTest).toHaveBeenCalledOnce();
    expect(onSelect).toHaveBeenCalledWith(true);
    expect(onOpen).not.toHaveBeenCalled();
    await act(() => button('Player 1').click());
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('leaves out moving and selecting where the list allows neither', async () => {
    await render(<ListRow idx={0} img="" title="Player 1" active onOpen={vi.fn()} />);
    expect(document.querySelector('input[type="checkbox"]')).toBeNull();
    expect(document.querySelector('[aria-label="selection.move"]')).toBeNull();
    expect(button('Player 1').getAttribute('aria-current')).toBe('true');
  });

  it.each([
    { split: true, opened: false, shown: true },
    { split: false, opened: false, shown: false },
    { split: false, opened: true, shown: true },
  ])('shows the editor: $shown, with split $split and opened $opened', async (props) => {
    await render(
      <ListWithEditor {...props} editor={<p>The editor</p>} editorTitle="Edit" onClose={vi.fn()}>
        <p>The list</p>
      </ListWithEditor>
    );
    expect(document.body.textContent).toContain('The list');
    expect(document.body.textContent?.includes('The editor')).toBe(props.shown);
  });
});
