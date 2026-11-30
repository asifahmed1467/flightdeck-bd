/**
 * k6: 200 users try to hold the same seat at the same moment. Passes only if exactly one gets it
 * (201) and every other one is told SEAT_TAKEN (409).
 *
 * Run against a local or staging deployment, never production (the winner holds a real seat for
 * 10 minutes). Each virtual user needs its own signed-in session:
 *
 *   1. LOAD_TEST=yes pnpm tsx scripts/k6/make-sessions.ts      (writes sessions.json)
 *   2. k6 run -e BASE_URL=http://localhost:3100 -e FLIGHT_ID=<uuid> -e SEAT=12A \
 *        scripts/k6/hold-contention.js
 *
 * Use a seat that is free, and wait 10 minutes (or pick another) before running again.
 */
/* global __ENV, open */
import { check, fail } from 'k6';
import { SharedArray } from 'k6/data';
import exec from 'k6/execution';
import http from 'k6/http';
import { Counter } from 'k6/metrics';

const USERS = 200;
const BASE_URL = __ENV.BASE_URL;
const FLIGHT_ID = __ENV.FLIGHT_ID;
const SEAT = __ENV.SEAT || '12A';

const sessions = new SharedArray('sessions', () => JSON.parse(open('./sessions.json')));

const won = new Counter('holds_won');
const taken = new Counter('holds_taken');
const unexpected = new Counter('holds_unexpected');

export const options = {
  scenarios: {
    rush: { executor: 'per-vu-iterations', vus: USERS, iterations: 1, maxDuration: '2m' },
  },
  thresholds: {
    holds_won: ['count==1'],
    holds_taken: [`count==${USERS - 1}`],
    holds_unexpected: ['count==0'],
  },
};

export function setup() {
  if (!BASE_URL || !FLIGHT_ID) fail('Set BASE_URL and FLIGHT_ID');
  if (sessions.length < USERS) fail(`sessions.json needs ${USERS} sessions`);
  // Counters with no samples would pass their thresholds silently.
  won.add(0);
  taken.add(0);
  unexpected.add(0);
  // Start everyone at the same instant.
  return { startAt: Date.now() + 3000 };
}

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () =>
    Math.floor(Math.random() * 16).toString(16),
  );
}

export default function rush(data) {
  const wait = data.startAt - Date.now();
  if (wait > 0) {
    const until = Date.now() + wait;
    while (Date.now() < until) {
      // k6 `sleep` is too coarse to line users up.
    }
  }
  const response = http.post(
    `${BASE_URL}/api/holds`,
    JSON.stringify({ flightId: FLIGHT_ID, seatNos: [SEAT] }),
    {
      headers: {
        'content-type': 'application/json',
        'idempotency-key': uuid(),
        origin: BASE_URL,
        cookie: sessions[exec.vu.idInTest - 1].cookie,
      },
      responseCallback: http.expectedStatuses(201, 409),
    },
  );
  const code = response.status === 409 ? response.json('error.code') : null;
  if (response.status === 201) won.add(1);
  else if (code === 'SEAT_TAKEN') taken.add(1);
  else {
    unexpected.add(1);
    console.error(`unexpected ${response.status}: ${response.body}`);
  }
  check(response, { 'won or SEAT_TAKEN': () => response.status === 201 || code === 'SEAT_TAKEN' });
}
