import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, ColorInput, Group } from '@mantine/core';
import { isSellerColor } from './sellerTheme';

// Saved when the picker is let go of, or a whole color has been typed
export function SellerColorInput({
  value,
  onSave,
}: {
  value: string;
  onSave: (color: string) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(value);

  // It can arrive after the page is up, as connecting leaves the branding for later
  useEffect(() => setDraft(value), [value]);

  return (
    <Group align="flex-end" gap="sm">
      <ColorInput
        style={{ flex: 1 }}
        label={t('commercial.buttonColor')}
        description={t('commercial.buttonColorHint')}
        placeholder="#228be6"
        format="hex"
        value={draft}
        onChange={setDraft}
        onChangeEnd={(color) => {
          if (isSellerColor(color) && color !== value) {
            onSave(color);
          }
        }}
      />
      {value && (
        <Button variant="default" onClick={() => onSave('')}>
          {t('commercial.buttonColorReset')}
        </Button>
      )}
    </Group>
  );
}
