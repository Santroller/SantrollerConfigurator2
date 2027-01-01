import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMigrate } from '@/components/Migrate/migrateStore';
import { isPinnedProfile } from '@/components/SettingsContext/pinnedProfiles';
import { ConfigState, useConfigStore } from '@/components/SettingsContext/SettingsContext';

// Whether the next thing to do with the connected controller is make its first profile: it has none,
// and nothing like a firmware update needs doing first
export function needsFirstProfile(state: ConfigState) {
  return (
    state.connected &&
    !state.simpleMode &&
    !state.hung &&
    !state.configLoadError &&
    !state.updating &&
    !state.uf2Required &&
    (state.latest || state.firmwareNewer) &&
    (state.config.profiles ?? []).every(isPinnedProfile)
  );
}

/**
 * Opens the builds to pick from when a controller without any profiles connects. Only as it connects,
 * so the page can still be come back to, like to load a config from a file. Returns whether to point
 * to them instead.
 */
export function useFirstSetup() {
  const navigate = useNavigate();
  const connected = useConfigStore((state) => state.connected);
  const needed = useConfigStore(needsFirstProfile);
  // Installing Santroller opens the next page itself, once it's done with the controller
  const installing = useMigrate((state) => state.flow.step !== 'idle');
  const wasConnected = useRef(connected);

  useEffect(() => {
    const justConnected = connected && !wasConnected.current;
    wasConnected.current = connected;
    if (justConnected && needed && !installing) {
      navigate('/profiles/new');
    }
  }, [connected, needed, installing, navigate]);

  return needed && !installing;
}
