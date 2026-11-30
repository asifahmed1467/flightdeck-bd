import { holdApi } from '@/server/holds';

export const GET = holdApi.list;
export const POST = holdApi.create;
