import { useFormatter } from 'use-intl';

const KILOBYTE = 1024;

/** Writes a number of bytes the way people talk about files. */
export function useFileSize() {
  const format = useFormatter();
  return (bytes: number) => {
    const kilobytes = bytes / KILOBYTE;
    const isLarge = kilobytes >= KILOBYTE;
    return format.number(isLarge ? kilobytes / KILOBYTE : kilobytes, {
      style: 'unit',
      unit: isLarge ? 'megabyte' : 'kilobyte',
      maximumFractionDigits: isLarge ? 1 : 0,
    });
  };
}
