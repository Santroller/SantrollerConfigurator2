import { create } from 'zustand';

const STORAGE_KEY = 'santroller.guides.choices';

function load(): Record<string, string> {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

// Choices made on a guide's steps that decide which of its other steps are shown, such as whether
// an optional part is being built. Remembered between sessions, and passed to each step's visible().
export const useGuideChoices = create<{
  choices: Readonly<Record<string, string>>;
  setChoice: (key: string, value: string) => void;
}>((set, get) => ({
  choices: load(),
  setChoice: (key, value) => {
    const choices = { ...get().choices, [key]: value };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(choices));
    } catch {
      // Ignore storage issues
    }
    set({ choices });
  },
}));

/** A guide choice, and whether it has been made yet */
export function useGuideChoice<T extends string>(
  key: string,
  fallback: T
): [T, (value: T) => void, boolean] {
  const saved = useGuideChoices((state) => state.choices[key]) as T | undefined;
  const setChoice = useGuideChoices((state) => state.setChoice);
  return [saved ?? fallback, (value: T) => setChoice(key, value), saved !== undefined];
}
