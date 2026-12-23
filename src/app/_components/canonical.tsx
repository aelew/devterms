'use client';

import { usePathname } from 'next/navigation';

import { env } from '@/env';

export function Canonical() {
  const pathname = usePathname();
  const url = env.NEXT_PUBLIC_BASE_URL + pathname;

  return (
    <>
      <link rel="canonical" href={url} />
      <meta property="og:url" content={url} />
    </>
  );
}
