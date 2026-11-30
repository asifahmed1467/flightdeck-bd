import { authHandlers } from './auth';
import { bookingHandlers } from './bookings';
import { flightHandlers } from './flights';
import { holdHandlers } from './holds';
import { paymentHandlers } from './payments';

export const handlers = [
  ...authHandlers,
  ...flightHandlers,
  ...holdHandlers,
  ...bookingHandlers,
  ...paymentHandlers,
];
