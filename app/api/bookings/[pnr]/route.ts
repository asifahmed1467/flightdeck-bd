import { bookingApi } from '@/server/bookings';
import { tripApi } from '@/server/trips';

export const GET = bookingApi.get;
export const PATCH = tripApi.change;
export const DELETE = bookingApi.cancel;
