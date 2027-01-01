import {
  IconAlertTriangle,
  IconArrowRight,
  IconCheck,
  IconCpu,
  IconUsb,
} from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Alert, Badge, Box, Button, List, Stack, Text, Title } from '@mantine/core';
import { useConfigStore } from '@/components/SettingsContext/SettingsContext';
import { GuideList } from '../components/GuideList';
import { GuidePhoto } from '../components/GuidePhoto';
import { LiveDriver, LiveOnly } from '../components/LiveInputs';
import { LiveSteps } from '../components/LiveSteps';
import { MoreDetail } from '../components/MoreDetail';
import { StepWorkbench } from '../components/StepWorkbench';
import { WireTable } from '../components/WireTable';
import { SaveAction } from '../finish/testStep';
import { GuideStepProps } from '../types';
import { CONSOLE_AUTH_LINK } from '../usb/usbHostUtils';
import { gpPin, IMAGE_ALT, labelWithPin } from '../wiringText';
import { addAuthChip, authChipPinsSet, findAuthChip, XBOX_AUTH_I2C } from './xboxAuthSetup';

const P = 'guides.xbox-auth.steps';

// Most people are better off plugging a controller in. The guide also used to cover every console, so
// old links for a PS4 or PS5 end up here.
export function UsbPointer() {
  const { t } = useTranslation();
  const S = `${P}.auth-intro`;
  return (
    <Alert
      mb="md"
      color="blue"
      variant="light"
      icon={<IconUsb size={16} />}
      title={t(`${S}.usbTitle`)}
    >
      <Stack gap="xs" align="flex-start">
        <Text size="sm">{t(`${S}.usbBody`)}</Text>
        <Button
          size="xs"
          variant="light"
          component={Link}
          to={CONSOLE_AUTH_LINK}
          rightSection={<IconArrowRight size={14} />}
        >
          {t(`${S}.usbLink`)}
        </Button>
      </Stack>
    </Alert>
  );
}

// Supplies
export function XboxAuthIntroStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.auth-intro`;

  const guideContent = (
    <Stack gap="md">
      <Text size="sm">{t(`${S}.intro`)}</Text>

      <GuideList iconColor="teal" items={t(`${S}.supplies`, { returnObjects: true })} />
    </Stack>
  );

  return (
    <StepWorkbench
      title={t(`${S}.title`)}
      description={t(`${S}.description`)}
      guideContent={guideContent}
      isFirstStep={props.isFirstStep}
      isLastStep={props.isLastStep}
      onNext={props.onNext}
      onPrevious={props.onPrevious}
    />
  );
}

// The chip's own pins once it's added, which can be changed on the wiring step, or the ones it's
// added with
function useAuthPins() {
  const i2c = useConfigStore(findAuthChip)?.device.xboxOneAuth?.i2c;
  const sda = i2c?.sda != null && i2c.sda >= 0 ? i2c.sda : XBOX_AUTH_I2C.sda;
  const scl = i2c?.scl != null && i2c.scl >= 0 ? i2c.scl : XBOX_AUTH_I2C.scl;
  return { sda, scl, sdaPin: gpPin(sda), sclPin: gpPin(scl) };
}

// Wiring the chip and turning its driver on
export function XboxAuthWiringStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.auth-wiring`;
  const chip = useConfigStore(findAuthChip)?.device.xboxOneAuth;
  const resetPin = chip?.resetPin ?? -1;
  const pins = useAuthPins();

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepChipRemove`)}
          <Box my={6} maw={356}>
            <GuidePhoto
              src="/guides/xoneauth/image.png"
              alt={t(`${IMAGE_ALT}.xboxOneAuthChip`)}
              caption={t(`${S}.chipPinoutCaption`)}
            />
          </Box>
        </List.Item>
        <List.Item>
          {t(`${S}.stepChipWires`)}
          <Box my={6}>
            <WireTable
              heading={t(`${S}.thChipPin`)}
              rows={[
                { key: 'sda', wire: 'SDA', pin: pins.sdaPin },
                { key: 'clk', wire: 'CLK', pin: pins.sclPin },
                { key: 'vcc', wire: 'VCC', pin: labelWithPin('3V3(OUT)', 36) },
                { key: 'gnd', wire: 'GND', pin: labelWithPin('GND', 38) },
                {
                  key: 'rst',
                  wire: 'RST',
                  pin: resetPin >= 0 ? gpPin(resetPin) : t(`${S}.resetNotSet`),
                },
                { key: 'nc', wire: 'NC', pin: t(`${S}.ncPin`) },
              ]}
            />
          </Box>
        </List.Item>
        <List.Item>
          {t(`${S}.stepChipCheck`)}
          <Alert
            color="yellow"
            variant="light"
            my={6}
            icon={<IconAlertTriangle size={16} />}
            title={t(`${S}.chipWarningTitle`)}
          >
            {t(`${S}.chipWarning`)}
          </Alert>
        </List.Item>
        <List.Item>
          {t(`${S}.stepChipDriver`)}
          {/* It's only looked for when the Pico starts, so the test step says whether it was found */}
          <LiveDriver
            kind="xboxOneAuth"
            showFound={false}
            label={t(`${S}.chipAddBtn`)}
            activeLabel={t(`${S}.chipConfiguredBadge`, pins)}
            active={authChipPinsSet(chip)}
            onEnable={addAuthChip}
          />
        </List.Item>
      </LiveSteps>
      <MoreDetail>
        <Text size="sm">{t(`${S}.detailReset`)}</Text>
        <Text size="sm">{t(`${S}.detailSharing`)}</Text>
      </MoreDetail>
    </Stack>
  );

  return (
    <StepWorkbench
      title={t(`${S}.title`)}
      description={t(`${S}.description`)}
      guideContent={guideContent}
      live
      isFirstStep={props.isFirstStep}
      isLastStep={props.isLastStep}
      onNext={props.onNext}
      onPrevious={props.onPrevious}
    />
  );
}

function AuthChipStatus() {
  const { t } = useTranslation();
  const connected = useConfigStore((state) => state.connected);
  const chip = useConfigStore(findAuthChip);
  const configured = authChipPinsSet(chip?.device.xboxOneAuth);

  return (
    <Stack gap="xs" align="flex-start">
      {!chip || !configured ? (
        <Badge size="lg" tt="none" color="gray" variant="light" leftSection={<IconCpu size={16} />}>
          {t(`${P}.auth-test.chipNotConfigured`)}
        </Badge>
      ) : connected && chip.connected ? (
        <Badge
          size="lg"
          tt="none"
          color="teal"
          variant="light"
          leftSection={<IconCheck size={16} />}
        >
          {t(`${P}.auth-test.chipReady`)}
        </Badge>
      ) : (
        <Badge
          size="lg"
          tt="none"
          color="yellow"
          variant="light"
          leftSection={<IconCpu size={16} />}
        >
          {t(`${P}.auth-test.chipNotDetected`)}
        </Badge>
      )}
      <Text size="sm" c="dimmed">
        {!chip || !configured
          ? t(`${P}.auth-test.chipNotConfiguredPrompt`)
          : chip.connected
            ? t(`${P}.auth-test.chipReadyPrompt`)
            : t(`${P}.auth-test.chipNotDetectedPrompt`)}
      </Text>
    </Stack>
  );
}

// Saving, then checking the chip is found
export function XboxAuthTestStep(props: GuideStepProps) {
  const { t } = useTranslation();
  const S = `${P}.auth-test`;
  const pins = useAuthPins();

  const guideContent = (
    <Stack gap="md">
      <LiveSteps>
        <List.Item>
          {t(`${S}.stepSave`)}
          <Box my={6}>
            <SaveAction />
          </Box>
        </List.Item>
        <List.Item>
          {t(`${S}.stepCheckChip`)}
          <LiveOnly>
            <AuthChipStatus />
          </LiveOnly>
        </List.Item>
        <List.Item>{t(`${S}.stepConsoleChip`)}</List.Item>
        <List.Item>{t(`${S}.stepPlayChip`)}</List.Item>
      </LiveSteps>

      <Title order={4}>{t(`${S}.troubleTitle`)}</Title>
      <GuideList
        iconColor="orange"
        items={t(`${S}.troubleChip`, { returnObjects: true, ...pins })}
      />
    </Stack>
  );

  return (
    <StepWorkbench
      title={t(`${S}.title`)}
      description={t(`${S}.description`)}
      guideContent={guideContent}
      live
      isFirstStep={props.isFirstStep}
      isLastStep={props.isLastStep}
      onNext={props.onNext}
      onPrevious={props.onPrevious}
    />
  );
}
