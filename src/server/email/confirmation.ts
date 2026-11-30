/** The booking confirmation email, in the account's language. Never throws. */
import { eq } from 'drizzle-orm';

import { brand } from '../../config/brand';
import type { Locale } from '../../contracts/common';
import { formatBDT } from '../../lib/money';
import { formatDhakaDateTime } from '../../lib/time';
import { loadPassengers } from '../bookings/view';
import { bookings, users } from '../db/schema';
import type { Database } from '../db/types';
import { captureException } from '../observability';
import { loadFlight } from '../search/repository';
import type { Mailer } from './mailer';

const COPY = {
  en: {
    subject: 'Booking confirmed',
    intro: 'Your payment was received and your seats are confirmed.',
    pnr: 'Booking reference (PNR)',
    flight: 'Flight',
    route: 'Route',
    departure: 'Departure (Dhaka time)',
    passengers: 'Passengers',
    noSeat: 'infant, no seat',
    total: 'Total paid',
    outro: 'Open My Trips to see your boarding pass. The gate closes 20 minutes before departure.',
  },
  bn: {
    subject: 'বুকিং নিশ্চিত হয়েছে',
    intro: 'আপনার পেমেন্ট পাওয়া গেছে এবং আসন নিশ্চিত হয়েছে।',
    pnr: 'বুকিং রেফারেন্স (PNR)',
    flight: 'ফ্লাইট',
    route: 'রুট',
    departure: 'ছাড়ার সময় (ঢাকা)',
    passengers: 'যাত্রী',
    noSeat: 'শিশু, আসন নেই',
    total: 'মোট পরিশোধ',
    outro: 'বোর্ডিং পাস দেখতে "আমার ভ্রমণ" খুলুন। ছাড়ার ২০ মিনিট আগে গেট বন্ধ হয়।',
  },
} as const satisfies Record<Locale, Record<string, string>>;

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function compose(db: Database, bookingId: string) {
  const [found] = await db
    .select({ booking: bookings, locale: users.locale })
    .from(bookings)
    .innerJoin(users, eq(bookings.userId, users.id))
    .where(eq(bookings.id, bookingId));
  if (!found) return null;
  const { booking, locale } = found;
  const flight = await loadFlight(db, booking.flightId);
  if (!flight) return null;
  const travellers = await loadPassengers(db, booking.id);
  const copy = COPY[locale];
  const { record } = flight;
  const place = (airport: typeof record.origin) => `${airport.city[locale]} (${airport.iata})`;
  const rows: [string, string][] = [
    [copy.pnr, booking.pnr],
    [copy.flight, record.flightNo],
    [copy.route, `${place(record.origin)} → ${place(record.destination)}`],
    [copy.departure, formatDhakaDateTime(record.depAt, locale)],
    [copy.passengers, travellers.map((p) => `${p.fullName} (${p.seatNo ?? copy.noSeat})`).join(', ')],
    [copy.total, formatBDT(booking.totalPoisha, locale)],
  ];
  const subject = `${brand.name[locale]}: ${copy.subject} (${booking.pnr})`;
  const text = [copy.intro, '', ...rows.map(([k, v]) => `${k}: ${v}`), '', copy.outro].join('\n');
  const table = rows
    .map(([k, v]) => `<tr><th align="left">${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`)
    .join('');
  const html =
    // The panel brings its own background, so the brand's light text stays readable on any client.
    `<div lang="${locale}" style="background:${brand.colors.surface};color:${brand.colors.ink};padding:24px;border-radius:12px">` +
    `<h1 style="color:${brand.colors.primary}">${escapeHtml(brand.name[locale])}</h1>` +
    `<p>${escapeHtml(copy.intro)}</p><table cellpadding="6">${table}</table>` +
    `<p>${escapeHtml(copy.outro)}</p></div>`;
  return { to: booking.contactEmail, subject, text, html };
}

export async function sendConfirmation(db: () => Database, mailer: Mailer, bookingId: string): Promise<void> {
  try {
    const email = await compose(db(), bookingId);
    if (email) await mailer.send({ ...email, idempotencyKey: `booking-confirmed/${bookingId}` });
  } catch (error) {
    console.warn(`[email] confirmation for booking ${bookingId} not sent`, error);
    captureException(error, { tags: { email: 'booking-confirmation' } });
  }
}
