import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  IconAdjustments,
  IconAlertCircle,
  IconAlertTriangle,
  IconArrowBackUp,
  IconBook,
  IconBuildingStore,
  IconCheck,
  IconChevronDown,
  IconChevronUp,
  IconCopy,
  IconCpu,
  IconDeviceFloppy,
  IconDeviceGamepad2,
  IconDeviceGamepad3,
  IconDotsVertical,
  IconGitCompare,
  IconGridDots,
  IconGuitarPick,
  IconMoon,
  IconPiano,
  IconPlus,
  IconRocket,
  IconSettings,
  IconStack2,
  IconSun,
  IconTag,
  IconTrash,
  IconWorld,
} from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import {
  Link as RouterLink,
  NavLink as RouterNavLink,
  useLocation,
  useMatch,
  useNavigate,
  useNavigationType,
} from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';
import {
  ActionIcon,
  Alert,
  AppShell,
  Badge,
  Box,
  Burger,
  Button,
  Flex,
  Group,
  Image,
  Menu,
  Modal,
  NavLink,
  Space,
  Text,
  Tooltip,
  useMantineColorScheme,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { isGhostProfile } from '../Inputs/ghostProfile';
import { findProfileShadow } from '../Inputs/profileShadowing';
import { proto } from '../SettingsContext/config';
import { isPinnedProfile, useConfigStore } from '../SettingsContext/SettingsContext';
import classes from './Layout.module.css';

const DEFAULT_NAVBAR_WIDTH = 340;
const MIN_NAVBAR_WIDTH = 220;
const MAX_NAVBAR_WIDTH = 640;
const NAVBAR_WIDTH_STORAGE_KEY = 'santroller_navbar_width';

export function Layout({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const { colorScheme, toggleColorScheme } = useMantineColorScheme();
  const [opened, { toggle, close: closeNavbar }] = useDisclosure();
  const connected = useConfigStore((state) => state.connected);
  const hung = useConfigStore((state) => state.hung);
  const reloadLost = useConfigStore((state) => state.reloadLost && !state.connected);
  const webUsbReconnectNeeded = useConfigStore(
    (state) => state.webUsbReconnectNeeded && !state.hidDevice
  );
  const reconnectWebUsb = useConfigStore((state) => state.reconnectWebUsb);
  const deferredMode = useConfigStore((state) => (state.connected ? state.deferredMode : null));
  const updating = useConfigStore((state) => state.updating);
  const pollInputs = useConfigStore((state) => state.pollInputs);
  const activeProfile = useConfigStore((state) => state.currentProfile);
  const currentProfileInstance = useConfigStore((state) => state.currentProfileInstance);
  const activeProfiles = useConfigStore((state) => state.activeProfiles);
  const profiles = useConfigStore((state) => state.config.profiles!);
  // Profiles that one further up is always picked ahead of
  const shadowedBy = useMemo(
    () => profiles.map((_, i) => findProfileShadow(profiles, i)),
    [profiles]
  );
  // Profiles that show up as an extra controller that does nothing on an adapter
  const ghosts = useMemo(() => profiles.map((_, i) => isGhostProfile(profiles, i)), [profiles]);
  const setActiveProfile = useConfigStore((state) => state.setActiveProfile);
  const addStandbyProfile = useConfigStore((state) => state.addStandbyProfile);
  const addGlobalProfile = useConfigStore((state) => state.addGlobalProfile);
  const cloneProfile = useConfigStore((state) => state.cloneProfile);
  const deleteProfile = useConfigStore((state) => state.deleteProfile);
  const moveProfile = useConfigStore((state) => state.moveProfile);
  const toolInfo = useConfigStore((state) => state.toolInfo);
  const brandingPending = useConfigStore((state) => state.brandingPending);
  const simpleMode = useConfigStore((state) => state.simpleMode);
  const configModified = useConfigStore((state) => state.configModified && state.connected);
  // A profile switching modes makes the controller re-enumerate, and until it comes back there's
  // no device to save to
  const deviceGone = useConfigStore((state) => state.connected && !state.hidDevice);
  const waitingForReload = useConfigStore((state) => state.waitingForReload);
  // Every live edit also reloads the device in place for a moment, so only count a reload that
  // lasts, or the button would flash grey on each edit
  const [slowReload, setSlowReload] = useState(false);
  useEffect(() => {
    if (!waitingForReload) {
      setSlowReload(false);
      return;
    }
    const timer = setTimeout(() => setSlowReload(true), 300);
    return () => clearTimeout(timer);
  }, [waitingForReload]);
  const reloading = deviceGone || slowReload;
  const nav = useNavigate();
  const location = useLocation();
  const profilePage = useMatch('/profiles');
  // Switching between profiles keeps the tab that's open
  const profileLink = profilePage ? `/profiles${location.search}` : '/profiles';
  const seller = useConfigStore((state) => state.seller);
  const commitConfig = useConfigStore((state) => state.commitConfig);
  const discardChanges = useConfigStore((state) => state.discardChanges);
  const peripheralDevices = useConfigStore(
    useShallow((state) =>
      Object.values(state.deviceStatus).filter((status) => status.device?.peripheral != null)
    )
  );

  const [navbarWidth, setNavbarWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(NAVBAR_WIDTH_STORAGE_KEY);
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= MIN_NAVBAR_WIDTH && parsed <= MAX_NAVBAR_WIDTH) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return DEFAULT_NAVBAR_WIDTH;
  });

  const [isResizing, setIsResizing] = useState(false);
  const isResizingRef = useRef(false);

  const handleResizePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();

    isResizingRef.current = true;
    setIsResizing(true);

    const startX = e.clientX;
    const startWidth = navbarWidth;

    const onPointerMove = (moveEvent: PointerEvent) => {
      if (!isResizingRef.current) {
        return;
      }
      const delta = moveEvent.clientX - startX;
      const nextWidth = Math.min(
        Math.max(startWidth + delta, MIN_NAVBAR_WIDTH),
        Math.min(MAX_NAVBAR_WIDTH, window.innerWidth - 300)
      );
      setNavbarWidth(nextWidth);
    };

    const onPointerUp = (upEvent: PointerEvent) => {
      if (!isResizingRef.current) {
        return;
      }
      isResizingRef.current = false;
      setIsResizing(false);

      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);

      document.body.style.cursor = '';
      document.body.style.userSelect = '';

      const delta = upEvent.clientX - startX;
      const finalWidth = Math.min(
        Math.max(startWidth + delta, MIN_NAVBAR_WIDTH),
        Math.min(MAX_NAVBAR_WIDTH, window.innerWidth - 300)
      );
      try {
        localStorage.setItem(NAVBAR_WIDTH_STORAGE_KEY, String(Math.round(finalWidth)));
      } catch {
        // ignore
      }
    };

    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  const handleResizeDoubleClick = () => {
    setNavbarWidth(DEFAULT_NAVBAR_WIDTH);
    try {
      localStorage.setItem(NAVBAR_WIDTH_STORAGE_KEY, String(DEFAULT_NAVBAR_WIDTH));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const onWindowResize = () => {
      setNavbarWidth((current) => {
        const maxAllowed = Math.min(MAX_NAVBAR_WIDTH, window.innerWidth - 200);
        if (current > maxAllowed && maxAllowed >= MIN_NAVBAR_WIDTH) {
          return maxAllowed;
        }
        return current;
      });
    };
    window.addEventListener('resize', onWindowResize);
    return () => window.removeEventListener('resize', onWindowResize);
  }, []);

  useEffect(() => {
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, []);

  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [profileToDelete, setProfileToDelete] = useState<number | null>(null);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleSave = async () => {
    if (saveStatus === 'saving') {
      return;
    }
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }
    setSaveStatus('saving');
    try {
      await Promise.all([commitConfig(), new Promise((resolve) => setTimeout(resolve, 600))]);
      setSaveStatus('saved');
      saveTimeoutRef.current = setTimeout(() => {
        setSaveStatus('idle');
      }, 2500);
    } catch (e) {
      console.error('Failed to save configuration:', e);
      setSaveStatus('error');
      saveTimeoutRef.current = setTimeout(() => {
        setSaveStatus('idle');
      }, 3000);
    }
  };

  useEffect(() => {
    if (configModified && saveStatus === 'saved') {
      setSaveStatus('idle');
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = null;
      }
    }
  }, [configModified, saveStatus]);

  // The navbar covers the page on small screens, so close it once something in it was picked.
  // Picking a profile doesn't change the route, so that has to be watched too.
  useEffect(() => {
    closeNavbar();
  }, [location.pathname, location.search, activeProfile, currentProfileInstance, closeNavbar]);

  // A page opened from a scrolled one would otherwise start partway down. Going back or forward is left
  // to the browser, which restores where the page was. Runs before the page's own effects, so the pages
  // that scroll to something on opening still do.
  const navigationType = useNavigationType();
  useLayoutEffect(() => {
    if (navigationType !== 'POP') {
      window.scrollTo(0, 0);
    }
    // Only when the page changes: the type also changes with the query, eg between a guide's steps
  }, [location.pathname]);

  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, []);

  const showSave = configModified || saveStatus !== 'idle';
  const [discardOpened, setDiscardOpened] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const handleDiscard = async () => {
    setDiscarding(true);
    try {
      await discardChanges();
    } catch (e) {
      console.error('Failed to discard changes:', e);
    } finally {
      setDiscarding(false);
      setDiscardOpened(false);
    }
  };
  const targetProfile = profileToDelete !== null ? profiles[profileToDelete] : null;

  // Standby lighting and the global profile are always last, so they can't be moved and nothing moves
  // below them
  const movableProfiles = profiles.filter((x) => !isPinnedProfile(x)).length;
  const profileActions = (i: number) => {
    const pinned = isPinnedProfile(profiles[i]);
    if (pinned && profiles.length <= 1) {
      return null;
    }
    return (
      <Menu position="bottom-end" withinPortal>
        <Menu.Target>
          <ActionIcon
            size="sm"
            variant="subtle"
            color="gray"
            title={t('main.profile_actions')}
            aria-label={t('main.profile_actions')}
            // The row is a link, so clicks must not reach it
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
            }}
          >
            <IconDotsVertical size={14} />
          </ActionIcon>
        </Menu.Target>
        {/* React events bubble out of the portal to the row's link too */}
        <Menu.Dropdown onClick={(e) => e.stopPropagation()}>
          {movableProfiles > 1 && !pinned && (
            <>
              {/* Stays open so a profile can be moved several places in one go */}
              <Menu.Item
                closeMenuOnClick={false}
                leftSection={<IconChevronUp size={14} />}
                disabled={i === 0}
                onClick={() => moveProfile(i, i - 1)}
              >
                {t('main.move_profile_up', 'Move up')}
              </Menu.Item>
              <Menu.Item
                closeMenuOnClick={false}
                leftSection={<IconChevronDown size={14} />}
                disabled={i === movableProfiles - 1}
                onClick={() => moveProfile(i, i + 1)}
              >
                {t('main.move_profile_down', 'Move down')}
              </Menu.Item>
            </>
          )}
          {!pinned && (
            <Menu.Item leftSection={<IconCopy size={14} />} onClick={() => cloneProfile(i)}>
              {t('main.clone_profile')}
            </Menu.Item>
          )}
          {profiles.length > 1 && (
            <Menu.Item
              color="red"
              leftSection={<IconTrash size={14} />}
              onClick={() => setProfileToDelete(i)}
            >
              {t('main.delete_profile')}
            </Menu.Item>
          )}
        </Menu.Dropdown>
      </Menu>
    );
  };

  return (
    <>
      <Modal
        opened={profileToDelete !== null}
        onClose={() => setProfileToDelete(null)}
        title={t('delete_profile_dialog.title')}
        centered
      >
        {targetProfile?.opts?.name
          ? t('delete_profile_dialog.desc_named', {
              name: targetProfile.opts.name,
              defaultValue: t('delete_profile_dialog.desc'),
            })
          : t('delete_profile_dialog.desc')}
        <Space h="md" />
        <Flex justify="flex-end">
          <Group align="flex-end">
            <Button
              onClick={() => {
                if (profileToDelete !== null) {
                  deleteProfile(profileToDelete);
                  setProfileToDelete(null);
                }
              }}
              color="red"
            >
              {t('delete_profile_dialog.confirm')}
            </Button>
            <Button onClick={() => setProfileToDelete(null)}>{t('common.cancel')}</Button>
          </Group>
        </Flex>
      </Modal>
      <Modal
        opened={discardOpened}
        onClose={() => !discarding && setDiscardOpened(false)}
        title={t('save.discardTitle', 'Discard changes')}
        centered
      >
        {t(
          'save.discardDesc',
          'Everything changed since the last save will be lost, and the controller will go back to its saved config.'
        )}
        <Space h="md" />
        <Flex justify="flex-end">
          <Group align="flex-end">
            <Button onClick={handleDiscard} loading={discarding} color="red">
              {t('save.discardConfirm', 'Discard changes')}
            </Button>
            <Button onClick={() => setDiscardOpened(false)} disabled={discarding}>
              {t('common.cancel')}
            </Button>
          </Group>
        </Flex>
      </Modal>
      <AppShell
        // The header never changes height, so the page doesn't jump (eg mid drag) when there's something to save
        header={{ height: 50 }}
        navbar={{
          width: navbarWidth,
          breakpoint: 'sm',
          collapsed: { mobile: !opened },
        }}
        padding="md"
        transitionDuration={isResizing ? 0 : 200}
      >
        <AppShell.Header>
          <Flex h="100%" px="md" align="center" gap="sm" wrap="nowrap">
            <Box flex="1 1 0">
              <Burger opened={opened} h={40} onClick={toggle} hiddenFrom="sm" size="sm" />
            </Box>
            {/* No room for it beside the save buttons on a phone */}
            <Box flex="0 1 auto" miw={0} visibleFrom={showSave ? 'sm' : undefined}>
              <Flex direction="column" align="center" gap={4}>
                {/* Not the Santroller logo while a seller's is on its way */}
                {brandingPending ? (
                  <Box h={34} />
                ) : (
                  <Image
                    src={
                      toolInfo?.logo?.length
                        ? URL.createObjectURL(
                            new Blob([new Uint8Array(toolInfo.logo)], { type: 'image/png' })
                          )
                        : '/Icons/logoSide.png'
                    }
                    h={34}
                    w="auto"
                    maw="100%"
                    fit="scale-down"
                    alt="santroller"
                  />
                )}
              </Flex>
            </Box>
            <Box flex="1 1 0">
              <Flex justify="flex-end" align="center" direction="row" gap="xs" wrap="nowrap">
                {showSave && (
                  <Group gap="xs" wrap="nowrap">
                    <Button
                      size="xs"
                      radius="md"
                      color={
                        saveStatus === 'saved'
                          ? 'teal'
                          : saveStatus === 'error'
                            ? 'red'
                            : saveStatus === 'saving'
                              ? 'blue'
                              : 'red'
                      }
                      loading={saveStatus === 'saving'}
                      disabled={reloading && (saveStatus === 'idle' || saveStatus === 'error')}
                      loaderProps={{ type: 'dots' }}
                      leftSection={
                        saveStatus === 'saved' ? (
                          <IconCheck size={16} stroke={2.5} />
                        ) : saveStatus === 'error' ? (
                          <IconAlertCircle size={16} stroke={2} />
                        ) : saveStatus === 'saving' ? undefined : (
                          <IconDeviceFloppy size={16} stroke={1.5} />
                        )
                      }
                      onClick={
                        saveStatus === 'saved' || saveStatus === 'saving' ? undefined : handleSave
                      }
                      style={{
                        transition: 'all 200ms ease',
                        cursor: saveStatus === 'saved' ? 'default' : undefined,
                      }}
                    >
                      {saveStatus === 'saving'
                        ? t('save.saving', 'Saving...')
                        : saveStatus === 'saved'
                          ? t('save.saved', 'Saved!')
                          : saveStatus === 'error'
                            ? t('save.failed', 'Save failed')
                            : t('save.saveChanges', 'Save changes')}
                    </Button>
                    {saveStatus === 'idle' && (
                      <Button
                        size="xs"
                        radius="md"
                        variant="default"
                        leftSection={<IconArrowBackUp size={16} stroke={1.5} />}
                        disabled={reloading}
                        onClick={() => setDiscardOpened(true)}
                      >
                        {t('save.discard', 'Discard changes')}
                      </Button>
                    )}
                  </Group>
                )}
                <ActionIcon
                  variant="filled"
                  aria-label={t('layout.theme', 'Theme')}
                  onClick={toggleColorScheme}
                >
                  {colorScheme === 'dark' && <IconSun />}
                  {colorScheme === 'light' && <IconMoon />}
                  {colorScheme === 'auto' && <IconMoon />}
                </ActionIcon>
              </Flex>
            </Box>
          </Flex>
        </AppShell.Header>
        <AppShell.Navbar p={0} style={{ overflow: 'visible' }}>
          <Box p="md" style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', height: '100%' }}>
            <NavLink
              component={RouterNavLink}
              to="/"
              onClick={() => {
                pollInputs(false);
                nav('/');
              }}
              label={t('nav.main', 'Main')}
              leftSection={<IconSettings size={16} stroke={1.5} />}
            />
            {!connected && (
              <NavLink
                component={RouterNavLink}
                to="/setup"
                onClick={() => {
                  nav('/setup');
                }}
                label={t('nav.setup', 'Setup a new device')}
                leftSection={<IconRocket size={16} stroke={1.5} />}
              />
            )}
            {connected && (
              <>
                {!simpleMode && (
                  <NavLink
                    disabled={updating}
                    component={RouterNavLink}
                    to="/devices"
                    onClick={() => {
                      pollInputs(false);
                      nav('/devices');
                    }}
                    label={t('nav.devices', 'Devices')}
                    leftSection={<IconSettings size={16} stroke={1.5} />}
                  />
                )}
                {!simpleMode && (
                  <NavLink
                    disabled={updating}
                    component={RouterNavLink}
                    to="/controller"
                    onClick={() => {
                      pollInputs(false);
                      nav('/controller');
                    }}
                    label={t('nav.controller')}
                    leftSection={<IconAdjustments size={16} stroke={1.5} />}
                  />
                )}
                {!simpleMode && peripheralDevices.length > 0 && (
                  <NavLink
                    disabled={updating}
                    href="#peripherals"
                    label={t('nav.peripherals', 'Peripherals')}
                    leftSection={<IconCpu size={16} stroke={1.5} />}
                    defaultOpened
                  >
                    {peripheralDevices.map((pStatus) => {
                      const addrHex = (pStatus.device.peripheral?.address || 0x75).toString(16);
                      const currentParamId = new URLSearchParams(location.search).get('id');
                      const isActive =
                        location.pathname === '/peripherals' &&
                        (currentParamId === pStatus.id || (!currentParamId && pStatus.id === '0'));
                      return (
                        <NavLink
                          disabled={updating}
                          key={`peripheral-${pStatus.id}`}
                          component={RouterLink}
                          to={`/peripherals?id=${pStatus.id}`}
                          active={isActive}
                          label={t('nav.peripheralAddress', { address: `0x${addrHex}` })}
                          leftSection={<IconCpu size={16} stroke={1.5} />}
                        />
                      );
                    })}
                  </NavLink>
                )}
                {!simpleMode && (
                  <NavLink
                    disabled={updating}
                    component={RouterNavLink}
                    to="/labels"
                    onClick={() => {
                      pollInputs(false);
                      nav('/labels');
                    }}
                    label={t('nav.pinLabels', 'Pin Labels')}
                    leftSection={<IconTag size={16} stroke={1.5} />}
                  />
                )}
                {(!simpleMode || hung) && (
                  <NavLink
                    disabled={updating}
                    component={RouterNavLink}
                    to="/debug"
                    onClick={() => {
                      pollInputs(false);
                      nav('/debug');
                    }}
                    label={t('nav.debug', 'Debug')}
                    leftSection={<IconPiano size={16} stroke={1.5} />}
                  />
                )}
                {!simpleMode && (
                  <NavLink
                    disabled={updating || hung}
                    component={RouterNavLink}
                    to="/matrix-scanner"
                    onClick={() => {
                      pollInputs(false);
                      nav('/matrix-scanner');
                    }}
                    label={t('nav.matrixScanner', 'Matrix Scanner')}
                    leftSection={<IconGridDots size={16} stroke={1.5} />}
                  />
                )}
                <NavLink
                  disabled={updating}
                  href="#profiles"
                  label={t('nav.profiles', 'Profiles')}
                  leftSection={<IconDeviceGamepad3 size={16} stroke={1.5} />}
                  defaultOpened
                >
                  {profiles.flatMap((x, i) => {
                    const instanceCount =
                      activeProfiles?.filter((id) => id === x.opts.uid).length ?? 0;

                    if (instanceCount <= 1) {
                      const label = (
                        <Group
                          gap="xs"
                          justify="space-between"
                          wrap="nowrap"
                          style={{ width: '100%' }}
                        >
                          <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                            {x.opts.name}
                          </span>
                          <Group gap={4} wrap="nowrap">
                            {shadowedBy[i] && (
                              <Tooltip
                                multiline
                                w={240}
                                label={t('main.profile_never_matches', {
                                  name: profiles[shadowedBy[i]!.profileIdx]?.opts.name ?? '',
                                })}
                              >
                                <IconAlertTriangle
                                  size={14}
                                  color="var(--mantine-color-orange-6)"
                                  aria-label={t('main.profile_never_matches', {
                                    name: profiles[shadowedBy[i]!.profileIdx]?.opts.name ?? '',
                                  })}
                                />
                              </Tooltip>
                            )}
                            {ghosts[i] && !shadowedBy[i] && (
                              <Tooltip multiline w={240} label={t('main.profile_ghost_controller')}>
                                <IconAlertTriangle
                                  size={14}
                                  color="var(--mantine-color-orange-6)"
                                  aria-label={t('main.profile_ghost_controller')}
                                />
                              </Tooltip>
                            )}
                            {instanceCount === 1 && (
                              <Badge size="xs" style={{ flexShrink: 0 }}>
                                {t('main.profile_active', 'Active')}
                              </Badge>
                            )}
                            {!simpleMode && profileActions(i)}
                          </Group>
                        </Group>
                      );
                      return [
                        <NavLink
                          disabled={updating}
                          key={x.opts.uid}
                          component={RouterLink}
                          to={profileLink}
                          onClick={() => setActiveProfile(i.toString(), 0)}
                          active={
                            profilePage != null &&
                            activeProfile === i &&
                            currentProfileInstance === 0
                          }
                          label={label}
                          leftSection={
                            x.opts.standbyLighting ? (
                              <IconMoon size={16} stroke={1.5} />
                            ) : x.opts.globalProfile ? (
                              <IconWorld size={16} stroke={1.5} />
                            ) : (
                              <IconDeviceGamepad3 size={16} stroke={1.5} />
                            )
                          }
                        />,
                      ];
                    }

                    // Profile is assigned multiple times (e.g. 2 gamepads and 2 drum kits) -> show each instance as a nav link item
                    return Array.from({ length: instanceCount }).map((_, instanceIdx) => {
                      const label = (
                        <Group
                          gap="xs"
                          justify="space-between"
                          wrap="nowrap"
                          style={{ width: '100%' }}
                        >
                          <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                            {`${x.opts.name} (${instanceIdx + 1})`}
                          </span>
                          <Group gap={4} wrap="nowrap">
                            <Badge size="xs" style={{ flexShrink: 0 }}>
                              {t('main.profile_active', 'Active')}
                            </Badge>
                            {!simpleMode && profileActions(i)}
                          </Group>
                        </Group>
                      );
                      return (
                        <NavLink
                          disabled={updating}
                          key={`${x.opts.uid}-instance-${instanceIdx}`}
                          component={RouterLink}
                          to={profileLink}
                          onClick={() => setActiveProfile(i.toString(), instanceIdx)}
                          active={
                            profilePage != null &&
                            activeProfile === i &&
                            currentProfileInstance === instanceIdx
                          }
                          label={label}
                          leftSection={<IconDeviceGamepad3 size={16} stroke={1.5} />}
                        />
                      );
                    });
                  })}
                  {!simpleMode && (
                    <NavLink
                      disabled={updating}
                      component={RouterNavLink}
                      to="/profiles/new"
                      label={t('nav.addProfile', 'Add profile')}
                      onClick={() => pollInputs(false)}
                      leftSection={<IconPlus size={16} stroke={1.5} />}
                    />
                  )}
                  {!simpleMode && !profiles.some((x) => x.opts.standbyLighting) && (
                    <NavLink
                      disabled={updating}
                      href="#add-standby-lighting"
                      label={t('nav.addStandbyLighting')}
                      onClick={addStandbyProfile}
                      leftSection={<IconPlus size={16} stroke={1.5} />}
                    />
                  )}
                  {!simpleMode && !profiles.some((x) => x.opts.globalProfile) && (
                    <NavLink
                      disabled={updating}
                      href="#add-global-profile"
                      label={t('nav.addGlobalProfile')}
                      onClick={addGlobalProfile}
                      leftSection={<IconPlus size={16} stroke={1.5} />}
                    />
                  )}
                </NavLink>
              </>
            )}
            {/* The commercial tool works on a connected device, so there's nothing to show before one */}
            {connected && (!simpleMode || seller) && (
              <NavLink
                disabled={updating}
                component={RouterNavLink}
                to="/commercial-tool"
                onClick={() => {
                  pollInputs(false);
                  nav('/commercial-tool');
                }}
                label={t('nav.commercial', 'Commercial Tooling')}
                leftSection={<IconBuildingStore size={16} stroke={1.5} />}
              />
            )}
            {/* Listed in the open under a heading rather than in a collapsed group, where they went
                unseen */}
            {!simpleMode && (
              <>
                <Group gap={6} px="sm" pt="md" pb={4} c="dimmed">
                  <IconBook size={14} stroke={1.5} />
                  <Text size="xs" fw={700} tt="uppercase">
                    {t('nav.documentation', 'Documentation')}
                  </Text>
                </Group>
                {connected && (
                  <NavLink
                    component={RouterNavLink}
                    to="/setup"
                    onClick={() => {
                      pollInputs(false);
                      nav('/setup');
                    }}
                    active={location.pathname === '/setup'}
                    label={t('nav.gettingStarted', 'Getting Started')}
                    leftSection={<IconRocket size={16} stroke={1.5} />}
                  />
                )}
                <NavLink
                  component={RouterNavLink}
                  to="/guides"
                  // The router would mark every guide as this page, Using Santroller 2 included, and
                  // Mantine highlights that too, so only the active check below decides
                  end
                  onClick={() => {
                    pollInputs(false);
                    nav('/guides');
                  }}
                  active={
                    location.pathname.startsWith('/guide') &&
                    location.pathname !== '/guides/using-santroller'
                  }
                  label={t('guides.navTitle', 'Build Guides & Docs')}
                  leftSection={<IconGuitarPick size={16} stroke={1.5} />}
                />
                <NavLink
                  component={RouterNavLink}
                  to="/supported-hardware"
                  onClick={() => {
                    pollInputs(false);
                    nav('/supported-hardware');
                  }}
                  active={
                    location.pathname === '/supported-hardware' || location.pathname === '/hardware'
                  }
                  label={t('nav.supportedHardware', 'Supported Hardware')}
                  leftSection={<IconCpu size={16} stroke={1.5} />}
                />
                <NavLink
                  component={RouterNavLink}
                  to="/compatibility"
                  onClick={() => {
                    pollInputs(false);
                    nav('/compatibility');
                  }}
                  active={
                    location.pathname === '/compatibility' ||
                    location.pathname === '/emulation-modes'
                  }
                  label={t('nav.compatibility', 'Console Compatibility')}
                  leftSection={<IconDeviceGamepad2 size={16} stroke={1.5} />}
                />
                <NavLink
                  component={RouterNavLink}
                  to="/guides/using-santroller"
                  onClick={() => {
                    pollInputs(false);
                    nav('/guides/using-santroller');
                  }}
                  active={location.pathname === '/guides/using-santroller'}
                  label={t('nav.usingSantroller', 'Using Santroller 2')}
                  leftSection={<IconStack2 size={16} stroke={1.5} />}
                />
                <NavLink
                  component={RouterNavLink}
                  to="/differences"
                  onClick={() => {
                    pollInputs(false);
                    nav('/differences');
                  }}
                  active={
                    location.pathname === '/differences' ||
                    location.pathname === '/firmware-differences'
                  }
                  label={t('nav.differences', 'Firmware Differences')}
                  leftSection={<IconGitCompare size={16} stroke={1.5} />}
                />
              </>
            )}
          </Box>
          <Box
            visibleFrom="sm"
            className={`${classes.resizer} ${isResizing ? classes.resizerActive : ''}`}
            onPointerDown={handleResizePointerDown}
            onDoubleClick={handleResizeDoubleClick}
            title={t('layout.resizeSidebar', 'Drag to resize sidebar (double-click to reset)')}
            role="separator"
            aria-orientation="vertical"
            aria-valuenow={Math.round(navbarWidth)}
            aria-valuemin={MIN_NAVBAR_WIDTH}
            aria-valuemax={MAX_NAVBAR_WIDTH}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                const next = Math.max(MIN_NAVBAR_WIDTH, navbarWidth - 20);
                setNavbarWidth(next);
                try {
                  localStorage.setItem(NAVBAR_WIDTH_STORAGE_KEY, String(next));
                } catch {
                  // ignore
                }
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                const next = Math.min(MAX_NAVBAR_WIDTH, navbarWidth + 20);
                setNavbarWidth(next);
                try {
                  localStorage.setItem(NAVBAR_WIDTH_STORAGE_KEY, String(next));
                } catch {
                  // ignore
                }
              } else if (e.key === 'Home') {
                e.preventDefault();
                setNavbarWidth(MIN_NAVBAR_WIDTH);
                try {
                  localStorage.setItem(NAVBAR_WIDTH_STORAGE_KEY, String(MIN_NAVBAR_WIDTH));
                } catch {
                  // ignore
                }
              } else if (e.key === 'End') {
                e.preventDefault();
                setNavbarWidth(MAX_NAVBAR_WIDTH);
                try {
                  localStorage.setItem(NAVBAR_WIDTH_STORAGE_KEY, String(MAX_NAVBAR_WIDTH));
                } catch {
                  // ignore
                }
              } else if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleResizeDoubleClick();
              }
            }}
          />
        </AppShell.Navbar>
        <AppShell.Main>
          {deferredMode !== null && (
            <>
              <Alert
                variant="light"
                color="blue"
                title={t('connect.modeDeferredTitle')}
                icon={<IconAlertCircle />}
              >
                {t('connect.modeDeferred', {
                  mode: t(`consoleMode.${proto.ConsoleMode[deferredMode]}`),
                })}
              </Alert>
              <Space h="md" />
            </>
          )}
          {webUsbReconnectNeeded && (
            <>
              <Alert
                variant="light"
                color="blue"
                title={t('connect.webUsbReconnectTitle')}
                icon={<IconAlertCircle />}
              >
                <Text size="sm">{t('connect.webUsbReconnect')}</Text>
                <Button size="xs" mt="sm" onClick={() => void reconnectWebUsb()}>
                  {t('connect.webUsbReconnectButton')}
                </Button>
              </Alert>
              <Space h="md" />
            </>
          )}
          {reloadLost && (
            <>
              <Alert
                variant="light"
                color="yellow"
                title={t('connect.reloadLostTitle')}
                icon={<IconAlertCircle />}
                withCloseButton
                onClose={() => useConfigStore.setState({ reloadLost: false })}
              >
                {t('connect.reloadLost')}
              </Alert>
              <Space h="md" />
            </>
          )}
          {children}
        </AppShell.Main>
      </AppShell>
    </>
  );
}
