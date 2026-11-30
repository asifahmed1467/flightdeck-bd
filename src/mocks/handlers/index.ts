import { authHandlers } from './auth';
import { bookingHandlers } from './bookings';
import { flightHandlers } from './flights';
import { holdHandlers } from './holds';
import { paymentHandlers } from './payments';
import { profileHandlers } from './profile';
import { tripHandlers } from './trips';

export const handlers = [
  ...authHandlers,
  ...flightHandlers,
  ...holdHandlers,
  ...bookingHandlers,
  ...paymentHandlers,
  ...tripHandlers,
  ...profileHandlers,
];
