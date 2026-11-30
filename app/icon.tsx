import { ImageResponse } from 'next/og';

import { BrandIcon } from '@/features/brand-art/brand-icon';

export const size = { width: 64, height: 64 };
export const contentType = 'image/png';

export default function Icon() {
  return new ImageResponse(<BrandIcon size={size.width} safe={0.96} />, size);
}
