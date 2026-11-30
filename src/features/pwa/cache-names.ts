import { brand } from '@/config/brand';

/** Every cache this app owns starts with this, so clearing never touches anyone else's. */
export const CACHE_PREFIX = `${brand.id}-`;
export const PAGES_PREFIX = `${CACHE_PREFIX}pages-`;
export const STATIC_PREFIX = `${CACHE_PREFIX}static-`;
