import { useEffect, useMemo, useState } from 'react';
import {
  IconAlertTriangle,
  IconExclamationCircle,
  IconSearch,
  IconUpload,
} from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Badge,
  Button,
  Code,
  FileButton,
  Group,
  Image,
  Loader,
  Modal,
  Paper,
  Radio,
  ScrollArea,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { desktopOs } from '@/components/DesktopDownload/DesktopDownloadButton';
import {
  BUILDER_CONFIG_PATHS,
  BuilderDeviceConfig,
  BuilderToolConfig,
  parseBuilderConfig,
  readDesktopBuilderConfig,
} from '@/components/Legacy/builderConfig';
import { legacyErrorReason } from '@/components/Legacy/warnings';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';

const isDesktop = typeof window !== 'undefined' && 'isTauri' in window;

function builderConfigPath() {
  const os = desktopOs();
  return os === 'mac' ? BUILDER_CONFIG_PATHS.macos : BUILDER_CONFIG_PATHS[os ?? 'windows'];
}

function ToolLogoThumbnail({ logo, alt }: { logo: Uint8Array; alt: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!logo.length) {
      setUrl(undefined);
      return;
    }
    const isJpeg = logo.length >= 2 && logo[0] === 0xff && logo[1] === 0xd8;
    const objectUrl = URL.createObjectURL(
      new Blob([new Uint8Array(logo)], { type: isJpeg ? 'image/jpeg' : 'image/png' })
    );
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [logo]);

  if (!url) {
    return null;
  }
  return <Image src={url} alt={alt} h={24} w="auto" fit="contain" />;
}

interface IndexedConfig {
  key: string;
  tool: BuilderToolConfig;
  sectionName: string;
  device: BuilderDeviceConfig;
}

interface LegacySellerImportModalProps {
  opened: boolean;
  onClose: () => void;
}

export function LegacySellerImportModal({ opened, onClose }: LegacySellerImportModalProps) {
  const { t } = useTranslation();
  const importLegacySellerConfig = useConfigStore((state) => state.importLegacySellerConfig);
  const [loading, setLoading] = useState(false);
  const [loadedFromDesktop, setLoadedFromDesktop] = useState(false);
  const [desktopNotFound, setDesktopNotFound] = useState(false);
  const [tools, setTools] = useState<BuilderToolConfig[] | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const loadBytes = (bytes: Uint8Array) => {
    const parsed = parseBuilderConfig(bytes);
    setTools(parsed);
    setSearch('');
    const allKeys: string[] = [];
    parsed.forEach((tool, ti) =>
      tool.sections.forEach((section, si) =>
        section.configs.forEach((_, di) => allKeys.push(`${ti}:${si}:${di}`))
      )
    );
    setSelectedKey(allKeys.length === 1 ? allKeys[0] : null);
    if (allKeys.length === 0) {
      setError(t('commercial.importBuilder.noConfigs'));
    } else {
      setError(null);
    }
  };

  useEffect(() => {
    if (!opened || !isDesktop || loadedFromDesktop) {
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setDesktopNotFound(false);
    readDesktopBuilderConfig()
      .then((data) => {
        if (cancelled) {
          return;
        }
        setLoadedFromDesktop(true);
        if (!data) {
          setDesktopNotFound(true);
          return;
        }
        try {
          loadBytes(data);
        } catch (e) {
          setError(t('commercial.importBuilder.readError', { error: legacyErrorReason(e) }));
        }
      })
      .catch((e) => {
        if (cancelled) {
          return;
        }
        setLoadedFromDesktop(true);
        setError(t('commercial.importBuilder.readError', { error: String(e) }));
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [opened, loadedFromDesktop]);

  const onPickFile = async (file: File | null) => {
    if (!file) {
      return;
    }
    setLoading(true);
    setError(null);
    setDesktopNotFound(false);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      loadBytes(bytes);
    } catch (e) {
      setTools(null);
      setSelectedKey(null);
      setError(t('commercial.importBuilder.readError', { error: legacyErrorReason(e) }));
    } finally {
      setLoading(false);
    }
  };

  const indexed = useMemo<IndexedConfig[]>(() => {
    if (!tools) {
      return [];
    }
    const items: IndexedConfig[] = [];
    tools.forEach((tool, ti) =>
      tool.sections.forEach((section, si) =>
        section.configs.forEach((device, di) => {
          items.push({
            key: `${ti}:${si}:${di}`,
            tool,
            sectionName: section.name,
            device,
          });
        })
      )
    );
    return items;
  }, [tools]);

  const query = search.trim().toLowerCase();
  const filteredTools = useMemo(() => {
    if (!tools) {
      return [];
    }
    return tools
      .map((tool, ti) => {
        const sections = tool.sections
          .map((section, si) => {
            const configs = section.configs
              .map((device, di) => ({ device, key: `${ti}:${si}:${di}` }))
              .filter(({ device }) => {
                if (!query) {
                  return true;
                }
                return [tool.toolName, section.name, device.productName, device.vendorName].some(
                  (text) => text.toLowerCase().includes(query)
                );
              });
            return { section, si, configs };
          })
          .filter((entry) => entry.configs.length > 0);
        return { tool, ti, sections };
      })
      .filter((entry) => entry.sections.length > 0);
  }, [tools, query]);

  const selected = indexed.find((item) => item.key === selectedKey);

  const onImport = async () => {
    if (!selected) {
      return;
    }
    setImporting(true);
    setError(null);
    try {
      await importLegacySellerConfig(selected.tool, selected.device);
      onClose();
    } catch (e) {
      setError(t('commercial.importBuilder.importError', { error: legacyErrorReason(e) }));
    } finally {
      setImporting(false);
    }
  };

  const handleClose = () => {
    if (!importing) {
      onClose();
    }
  };

  const showPathHint = !isDesktop || desktopNotFound || indexed.length === 0;

  return (
    <Modal
      opened={opened}
      onClose={handleClose}
      closeOnClickOutside={!importing}
      closeOnEscape={!importing}
      withCloseButton={!importing}
      title={t('commercial.importBuilder.title')}
      size="lg"
    >
      <Stack gap="sm">
        <Text size="sm">{t('commercial.importBuilder.intro')}</Text>

        {loading && (
          <Group gap="sm">
            <Loader size="sm" />
            <Text size="sm">{t('commercial.importBuilder.loading')}</Text>
          </Group>
        )}

        {!loading && showPathHint && (
          <Stack gap={6}>
            <Text size="sm" c={desktopNotFound ? 'dimmed' : undefined}>
              {desktopNotFound
                ? t('commercial.importBuilder.notFound')
                : t('commercial.importBuilder.fileHint')}
            </Text>
            <Code block>{builderConfigPath()}</Code>
          </Stack>
        )}

        {!loading && (
          <FileButton onChange={onPickFile} accept=".bin">
            {(props) => (
              <Button
                {...props}
                size="xs"
                variant="default"
                w="fit-content"
                disabled={importing}
                leftSection={<IconUpload size={14} />}
              >
                {indexed.length > 0
                  ? t('commercial.importBuilder.pickOtherFile')
                  : t('commercial.importBuilder.pickFile')}
              </Button>
            )}
          </FileButton>
        )}

        {error && (
          <Alert variant="light" color="red" icon={<IconExclamationCircle />}>
            <Text size="sm">{error}</Text>
          </Alert>
        )}

        {!loading && indexed.length > 0 && (
          <>
            {indexed.length > 6 && (
              <TextInput
                size="xs"
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
                placeholder={t('commercial.importBuilder.searchPlaceholder')}
                leftSection={<IconSearch size={14} />}
              />
            )}
            <Radio.Group value={selectedKey ?? ''} onChange={setSelectedKey}>
              <ScrollArea.Autosize mah={360} offsetScrollbars>
                <Stack gap="sm">
                  {filteredTools.length === 0 ? (
                    <Text size="sm" c="dimmed">
                      {t('commercial.importBuilder.noMatches')}
                    </Text>
                  ) : (
                    filteredTools.map(({ tool, ti, sections }) => (
                      <Paper key={ti} withBorder p="sm" radius="sm">
                        <Stack gap="xs">
                          <Group gap="sm">
                            <ToolLogoThumbnail logo={tool.logo} alt={tool.toolName} />
                            <Text fw={600} size="sm">
                              {tool.toolName || t('commercial.defaultToolName')}
                            </Text>
                          </Group>
                          {sections.map(({ section, si, configs }) => (
                            <Stack key={si} gap={6} pl={section.name ? 'xs' : 0}>
                              {section.name && (
                                <Text size="xs" fw={500} c="dimmed">
                                  {section.name}
                                </Text>
                              )}
                              {configs.map(({ device, key }) => (
                                <Radio
                                  key={key}
                                  value={key}
                                  disabled={importing}
                                  label={
                                    <Group gap="xs" wrap="wrap">
                                      <Text size="sm">
                                        {device.productName ||
                                          t('commercial.importBuilder.unnamed')}
                                      </Text>
                                      {device.vendorName && (
                                        <Text size="xs" c="dimmed">
                                          ({device.vendorName})
                                        </Text>
                                      )}
                                      <Badge size="xs" variant="light">
                                        {device.pico2 ? 'Pico 2' : 'Pico'}
                                      </Badge>
                                    </Group>
                                  }
                                />
                              ))}
                            </Stack>
                          ))}
                        </Stack>
                      </Paper>
                    ))
                  )}
                </Stack>
              </ScrollArea.Autosize>
            </Radio.Group>

            <Alert variant="light" color="orange" icon={<IconAlertTriangle />}>
              <Text size="sm">{t('commercial.importBuilder.replaces')}</Text>
            </Alert>
          </>
        )}

        <Group justify="flex-end">
          <Button variant="default" onClick={handleClose} disabled={importing}>
            {t('common.cancel')}
          </Button>
          <Button onClick={onImport} disabled={!selected || loading} loading={importing}>
            {t('commercial.importBuilder.import')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
