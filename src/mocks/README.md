# Mock API (MSW 3)

Serves every contract in `src/contracts` in the browser or in Vitest. All data is fake.

## Frontend setup (experience-engineer)

1. Create the service worker once and commit it:
   `pnpm exec msw init public --save` (writes `public/mockServiceWorker.js` and `msw.workerDirectory`
   in package.json). Re-run after upgrading `msw`.
2. Put `NEXT_PUBLIC_API_MOCKING=enabled` in `.env.development.local` (or the preview environment),
   then restart `pnpm dev`. The build fails if it is enabled on a Vercel production deployment.
3. Start mocks in a client provider before anything fetches. Keep the literal `process.env` check and
   the dynamic import, so normal builds leave the mocks out:

```tsx
'use client';
const MOCKING = process.env.NEXT_PUBLIC_API_MOCKING === 'enabled';

export function MockProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(!MOCKING);
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_API_MOCKING !== 'enabled') return;
    void import('@/mocks/browser').then((m) => m.startMocking()).then(() => setReady(true));
  }, []);
  return ready ? children : null; // render a designed loading state instead of null
}
```

If the worker fails to start, `startMocking()` rejects: render the error state.

## Behaviour to know

- Only browser requests are mocked. Server components and server `fetch` are not.
- State (account, session, holds, bookings) is kept in `localStorage`. There is **no session cookie**
  in mock mode: guard pages with `GET /api/auth/me`, not by reading cookies.
- Demo account: `demo@example.com` / `nokshi-demo-1`. `ratelimited@example.com` is always rate
  limited; 5 wrong passwords within a minute also limit an email.
- Error messages are Bangla when the request has `Accept-Language: bn`.
- Flights exist from today for 60 days. DAC-CGP and DAC-CXB (both ways) use the jet.
- Payment: `redirectUrl` is a dead address. When mocking, go to
  `/book/result?pnr=<pnr>&outcome=success` instead; the second status poll settles.
- There is no realtime server: subscribe with `mockControls.onSeatEvent(listener)`.

## Controls (`window.__nokshiMocks`, or `mockControls` in tests)

| Call | Effect |
|---|---|
| `reset()` | back to the seeded state |
| `setScenario({ delayMs: 1500 })` | loading states |
| `setScenario({ offline: true })` | network failure |
| `setScenario({ error: 'UPSTREAM_UNAVAILABLE' })` | any contract error code |
| `setScenario({ payment: 'fail' })` | failed payment |
| `takeSeats(flightId, ['7A'])` | someone else takes seats |
| `expireHolds()` | holds expire now |

## Vitest

```ts
import { mockControls, server } from '@/mocks/node';
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => mockControls.reset());
afterAll(() => server.close());
```

Node needs absolute URLs: `fetch('http://localhost/api/...')`.

## Real auth API (task 1.3)

Same contract at `/api/auth/*`. In addition:

- Signup bot trap: include a visually hidden, `tabIndex={-1}`, `autoComplete="off"` input named
  `website`, hidden from screen readers, and send its value in the signup JSON. Leave it empty:
  a filled value returns `FORBIDDEN`.
- Mutations must be same-origin `fetch` calls (the browser sends `Origin` itself).
- `RATE_LIMITED` carries `details.retryAfterSeconds`. A missing or unreachable database or Redis
  returns `UPSTREAM_UNAVAILABLE` (503): render the error state.
