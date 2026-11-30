import { bookingApi } from '@/server/bookings';

export const GET = bookingApi.list;
export const POST = bookingApi.create;
