import { useEffect, useState } from 'react';
import { TextInput, TextInputProps } from '@mantine/core';

interface SellerTextInputProps extends Pick<
  TextInputProps,
  'label' | 'description' | 'placeholder' | 'maxLength'
> {
  value: string;
  onSave: (value: string) => void;
  // What's wrong with a value that can't be saved
  validate?: (value: string) => string | undefined;
}

// Saved once it's finished, rather than on each key, so half a link never reaches the controller
export function SellerTextInput({ value, onSave, validate, ...props }: SellerTextInputProps) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string>();

  // It can arrive after the page is up, as connecting leaves the branding for later
  useEffect(() => {
    setDraft(value);
    setError(undefined);
  }, [value]);

  const save = () => {
    const text = draft.trim();
    const problem = text ? validate?.(text) : undefined;
    setError(problem);
    if (!problem && text !== value) {
      onSave(text);
    }
  };

  return (
    <TextInput
      {...props}
      value={draft}
      error={error}
      onChange={(event) => {
        setDraft(event.currentTarget.value);
        setError(undefined);
      }}
      onBlur={save}
      onKeyDown={(event) => event.key === 'Enter' && save()}
    />
  );
}
