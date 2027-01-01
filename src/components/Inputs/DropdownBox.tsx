import { useTranslation } from 'react-i18next';
import { Combobox, InputBase, MantineSize, Text, useCombobox } from '@mantine/core';

export type StandardEnum<T> = {
  [id: string]: T | string;
  [nu: number]: string;
};

export function DropdownBox<T extends number>({
  e,
  val,
  title,
  label,
  description,
  dispatch,
  exclude,
  optionDescriptions,
  size,
}: {
  e: StandardEnum<T>;
  val: T;
  title: string;
  label: string;
  description?: string;
  dispatch: (input: T) => void;
  exclude?: T[];
  // Shows each option's description in the dropdown, from the key `${optionDescriptions}${option}`
  optionDescriptions?: string;
  size?: MantineSize;
}) {
  const { t } = useTranslation();
  const inputCombobox = useCombobox({
    onDropdownOpen: () =>
      inputCombobox.updateSelectedOptionIndex('selected', { scrollIntoView: true }),
  });
  return (
    <Combobox
      store={inputCombobox}
      onOptionSubmit={(value) => {
        const selected = e[value as keyof typeof e];
        if (typeof selected === 'number') {
          dispatch(selected);
        }
        inputCombobox.closeDropdown();
      }}
    >
      <Combobox.Target>
        <InputBase
          size={size}
          label={t(title)}
          description={description && t(description)}
          component="button"
          type="button"
          pointer
          rightSection={<Combobox.Chevron />}
          rightSectionPointerEvents="none"
          styles={{
            input: {
              height: 'auto',
              minHeight: 'var(--input-height)',
              paddingTop: size === 'xs' ? 5 : 8,
              paddingBottom: size === 'xs' ? 5 : 8,
              whiteSpace: 'normal',
              textAlign: 'left',
              lineHeight: 1.3,
            },
          }}
          onClick={() => inputCombobox.toggleDropdown()}
        >
          {t(`${label}.${e[val as keyof typeof e]}`)}
        </InputBase>
      </Combobox.Target>

      <Combobox.Dropdown mah="300px" style={{ overflow: 'auto' }}>
        <Combobox.Options>
          {inputCombobox.dropdownOpened &&
            Object.keys(e)
              .filter((key) => isNaN(Number(key)) && !exclude?.includes(e[key] as T))
              .map((item) => (
                <Combobox.Option
                  value={item}
                  key={item}
                  selected={e[val as keyof typeof e] === item}
                >
                  {t(`${label}.${item}`)}
                  {optionDescriptions && (
                    <Text size="xs" opacity={0.7}>
                      {t(`${optionDescriptions}${item}`)}
                    </Text>
                  )}
                </Combobox.Option>
              ))}
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}
