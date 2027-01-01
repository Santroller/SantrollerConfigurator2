import { Image, Text } from '@mantine/core';

export function GuidePhoto({ src, alt, caption }: { src: string; alt: string; caption?: string }) {
  return (
    <div>
      <Image src={src} radius="md" alt={alt} />
      {caption && (
        <Text size="xs" c="dimmed" ta="center" mt={4}>
          {caption}
        </Text>
      )}
    </div>
  );
}
