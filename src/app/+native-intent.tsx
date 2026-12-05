import { nativeIntentPath } from '@/lib/deep-links';

export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}): string {
  try {
    return nativeIntentPath(path) ?? path;
  } catch {
    return path;
  }
}
