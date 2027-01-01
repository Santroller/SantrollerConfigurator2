import { create } from 'zustand';

const STORAGE_KEY = 'santroller.guides.setup.path';

function load(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'santroller1';
  } catch {
    return false;
  }
}

// Whether the last controller set up here came from Santroller 1, so Using Santroller 2 also says how
// that did the same things
export const useFromSantroller1 = create<{
  fromSantroller1: boolean;
  setFromSantroller1: (fromSantroller1: boolean) => void;
}>((set) => ({
  fromSantroller1: load(),
  setFromSantroller1: (fromSantroller1) => {
    try {
      localStorage.setItem(STORAGE_KEY, fromSantroller1 ? 'santroller1' : 'fresh');
    } catch {
      // Ignore storage issues
    }
    set({ fromSantroller1 });
  },
}));
