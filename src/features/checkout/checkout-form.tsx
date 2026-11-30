'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';

import { buttonClass } from '@/components/ui/button-styles';
import { bookingPrice, infantFarePoisha } from '@/config/booking-price';
import { BASE_POISHA } from '@/config/fares';
import { applyPromo } from '@/config/promo';
import { MeResponseSchema } from '@/contracts/auth';
import { BookingSchema, type Booking, type CreateBookingRequest } from '@/contracts/booking';
import type { FlightDetail } from '@/contracts/flight';
import type { Hold } from '@/contracts/hold';
import { SavedPassengersResponseSchema } from '@/contracts/profile';
import type { PassengerCounts } from '@/contracts/search';
import { api, type ApiFailure } from '@/features/api/client';
import { useApiQuery } from '@/features/api/use-api-query';
import { TextField } from '@/features/auth/text-field';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { dhakaDateKey } from '@/lib/time';

import { PassengerFields, selectClass } from './passenger-fields';
import {
  blankPassenger,
  initialPassengers,
  validateBooking,
  type FormErrors,
  type PassengerDraft,
} from './passenger-model';
import { PriceSummary } from './price-summary';
import { PromoField } from './promo-field';
import { problemText } from './problem-text';

export function CheckoutForm({
  hold,
  flight,
  counts,
  onBooked,
  onExpired,
  onAlreadyBooked,
}: {
  hold: Hold;
  flight: FlightDetail;
  counts: PassengerCounts;
  onBooked: (booking: Booking) => void;
  onExpired: () => void;
  onAlreadyBooked: () => void;
}) {
  const { t, locale } = useI18n();
  const copy = t.checkout;
  const [passengers, setPassengers] = useState(() =>
    initialPassengers(
      hold.seats.map((s) => s.seatNo),
      counts,
    ),
  );
  const [contact, setContact] = useState({ email: '', phone: '' });
  const [errors, setErrors] = useState<FormErrors>({});
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const [promo, setPromo] = useState<string | null>(null);
  // The same body keeps its key, so a retried request returns the same booking.
  const attempt = useRef<{ body: string; key: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const saved = useApiQuery('/api/profile/passengers', SavedPassengersResponseSchema);

  useEffect(() => {
    let live = true;
    void api('/api/auth/me', MeResponseSchema, { locale }).then((result) => {
      const user = result.ok ? result.data.user : null;
      if (!live || !user) return;
      setContact((c) => ({ email: c.email || user.email, phone: c.phone || (user.phone ?? '') }));
    });
    return () => {
      live = false;
    };
  }, [locale]);

  // Move to the first problem after a failed check.
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);

  const today = dhakaDateKey(new Date(hold.createdAt));
  const seated = passengers.filter((p) => p.seatNo !== null);
  const infants = passengers.length - seated.length;
  const adults = passengers.filter((p) => p.type === 'ADT').length;
  const undiscounted = bookingPrice(
    hold.seats.flatMap((s) => flight.fares.find((f) => f.classCode === s.classCode)?.adult ?? []),
    infants,
    infantFarePoisha(BASE_POISHA.LITE),
  );
  const estimate = applyPromo(undiscounted, promo);
  const update = (next: PassengerDraft) => {
    setPassengers((list) => list.map((p) => (p.id === next.id ? next : p)));
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setFailure(null);
    const checked = validateBooking(hold.holdId, passengers, contact, {
      today: dhakaDateKey(new Date()),
      departure: dhakaDateKey(flight.depAt),
    });
    setErrors(checked.errors);
    if (!checked.request) return;
    await send(promo ? { ...checked.request, promoCode: promo } : checked.request);
  }

  async function send(request: CreateBookingRequest) {
    const body = JSON.stringify(request);
    if (attempt.current?.body !== body) attempt.current = { body, key: crypto.randomUUID() };
    setBusy(true);
    const result = await api('/api/bookings', BookingSchema, {
      locale,
      method: 'POST',
      body: request,
      idempotencyKey: attempt.current.key,
    });
    setBusy(false);
    if (result.ok) {
      onBooked(result.data);
      return;
    }
    const problem = result.failure;
    if (problem.kind === 'api') {
      if (problem.code === 'HOLD_EXPIRED') {
        onExpired();
        return;
      }
      if (problem.code === 'INVALID_STATE') {
        onAlreadyBooked();
        return;
      }
      if (problem.code === 'IDEMPOTENCY_CONFLICT') attempt.current = null;
      if (problem.code === 'VALIDATION') {
        const known = copy.issues as Partial<Record<string, string>>;
        setErrors(
          Object.fromEntries(
            problem.issues.flatMap((i) => (i.rule && known[i.rule] ? [[i.path, i.rule]] : [])),
          ),
        );
      }
    }
    setFailure(problem);
  }

  const messageFor = (path: string) => {
    const key = errors[path];
    return key ? (copy.issues as Partial<Record<string, string>>)[key] : undefined;
  };
  const invalid = Object.keys(errors).length > 0;
  let infantNo = 0;

  return (
    <form ref={form} noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-6">
      <section aria-labelledby="passengers-heading" className="flex flex-col gap-3">
        <h2 id="passengers-heading" className="text-title font-semibold">
          {copy.passengers.heading}
        </h2>
        {passengers.map((passenger, index) => {
          const number = passenger.seatNo ? 0 : (infantNo += 1);
          const label = passenger.seatNo
            ? format(copy.passengers.seat, { seat: localDigits(passenger.seatNo, locale) })
            : format(copy.passengers.infant, { number: localDigits(number, locale) });
          const choices = saved.data?.passengers.filter(
            (p) => (p.type === 'INF') === (passenger.type === 'INF'),
          );
          return (
            <PassengerFields
              key={passenger.id}
              passenger={passenger}
              index={index}
              legend={label}
              today={today}
              errors={errors}
              onChange={update}
            >
              {choices && choices.length > 0 ? (
                <label className="flex flex-col gap-1 text-small font-semibold">
                  {copy.passengers.useSaved}
                  <select
                    className={selectClass}
                    value=""
                    onChange={(event) => {
                      const pick = choices.find((p) => p.id === event.target.value);
                      if (pick) {
                        update({
                          ...passenger,
                          type: pick.type,
                          fullName: pick.fullName,
                          dob: pick.dob ?? '',
                        });
                      }
                    }}
                  >
                    <option value="">{copy.passengers.choose}</option>
                    {choices.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.fullName}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {passenger.type === 'INF' ? (
                <button
                  type="button"
                  className={`${buttonClass('secondary')} self-start`}
                  onClick={() => {
                    setErrors({});
                    setPassengers((list) => list.filter((p) => p.id !== passenger.id));
                  }}
                >
                  {format(copy.passengers.removeInfant, { number: localDigits(number, locale) })}
                </button>
              ) : null}
            </PassengerFields>
          );
        })}
        {infants < adults ? (
          <button
            type="button"
            className={`${buttonClass('secondary')} self-start`}
            onClick={() => {
              setPassengers((list) => [...list, blankPassenger('INF', null)]);
            }}
          >
            {copy.passengers.addInfant}
          </button>
        ) : null}
        {messageFor('passengers') ? (
          <p role="alert" className="font-semibold text-danger">
            {messageFor('passengers')}
          </p>
        ) : null}
      </section>

      <section aria-labelledby="contact-heading" className="flex flex-col gap-3">
        <h2 id="contact-heading" className="text-title font-semibold">
          {copy.contact.heading}
        </h2>
        <TextField
          id="contact-email"
          type="email"
          autoComplete="email"
          label={copy.contact.email}
          error={messageFor('contact.email')}
          value={contact.email}
          onChange={(event) => {
            setContact({ ...contact, email: event.target.value });
          }}
        />
        <TextField
          id="contact-phone"
          type="tel"
          autoComplete="tel"
          label={copy.contact.phone}
          hint={copy.contact.phoneHint}
          error={messageFor('contact.phone')}
          value={contact.phone}
          onChange={(event) => {
            setContact({ ...contact, phone: event.target.value });
          }}
        />
      </section>

      <PromoField
        applied={promo}
        totalPoisha={undiscounted.totalPoisha}
        serverError={messageFor('promoCode')}
        onApply={(code) => {
          setPromo(code);
          setErrors((all) => Object.fromEntries(Object.entries(all).filter(([path]) => path !== 'promoCode')));
        }}
      />

      <PriceSummary lines={estimate.lines} totalPoisha={estimate.totalPoisha} note={copy.price.estimate} />

      {failure || invalid ? (
        <p role="alert" className="rounded-control border border-warning px-3 py-2 font-semibold">
          {invalid ? copy.fixErrors : failure ? problemText(failure, t) : ''}
        </p>
      ) : null}
      <button type="submit" disabled={busy} className={`${buttonClass('primary')} disabled:opacity-60`}>
        {busy ? copy.creating : copy.review}
      </button>
    </form>
  );
}
