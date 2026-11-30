import { pgEnum } from 'drizzle-orm/pg-core';

import { BookingStatusSchema, DocTypeSchema, PassengerTypeSchema } from '../../../contracts/booking';
import { CABIN_CLASSES, LocaleSchema } from '../../../contracts/common';
import { FlightStatusSchema } from '../../../contracts/flight';
import { PaymentStatusSchema } from '../../../contracts/payment';

/** `pgEnum` wants a non-empty tuple; Zod's `options` is typed as an array. */
const values = <T extends string>(schema: { options: T[] }) => schema.options as [T, ...T[]];

// Values come from the contracts, so the database and the API cannot drift apart.
export const localeEnum = pgEnum('locale', values(LocaleSchema));
export const cabinClassEnum = pgEnum('cabin_class', CABIN_CLASSES);
export const flightStatusEnum = pgEnum('flight_status', values(FlightStatusSchema));
export const bookingStatusEnum = pgEnum('booking_status', values(BookingStatusSchema));
export const passengerTypeEnum = pgEnum('passenger_type', values(PassengerTypeSchema));
export const docTypeEnum = pgEnum('doc_type', values(DocTypeSchema));
export const paymentStatusEnum = pgEnum('payment_status', values(PaymentStatusSchema));
