import { ImageResponse } from 'next/og';

import { APP_ICONS } from '@/features/brand-art/app-icons';
import { BrandIcon } from '@/features/brand-art/brand-icon';

export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return APP_ICONS.map(({ file }) => ({ file }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const icon = APP_ICONS.find((candidate) => candidate.file === file);
  if (!icon) return new Response(null, { status: 404 });
  return new ImageResponse(<BrandIcon size={icon.size} safe={icon.safe} />, {
    width: icon.size,
    height: icon.size,
  });
}
