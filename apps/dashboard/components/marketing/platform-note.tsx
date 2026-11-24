'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

const WINDOWS = 'Windows 10 and 11, 64-bit.';
const OTHER = 'Helix runs on Windows 10 and 11, 64-bit. This browser reports another system.';

export function isWindows(platform: string): boolean {
  return /win/i.test(platform);
}

export function PlatformNote({ className }: { className?: string }) {
  const [windows, setWindows] = React.useState(true);

  React.useEffect(() => {
    const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
    const platform = nav.userAgentData?.platform || nav.platform || nav.userAgent;
    setWindows(isWindows(platform));
  }, []);

  return (
    <p className={cn('transition-colors duration-200 ease-out', !windows && 'text-m-ink', className)} aria-live="polite">
      {windows ? WINDOWS : OTHER}
    </p>
  );
}
