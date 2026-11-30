/** Outgoing email behind a small interface. Resend over its REST API; nothing without a key. */
import { env, type EnvOf } from '../../env';

export type Email = { to: string; subject: string; html: string; text: string; idempotencyKey: string };

export type Mailer = { send: (email: Email) => Promise<void> };

const RESEND_URL = 'https://api.resend.com/emails';
const TIMEOUT_MS = 5000;

export function createResendMailer({
  config = (): EnvOf<'email'> | undefined => env.find('email'),
  http = (url: string, init: RequestInit) => fetch(url, init),
} = {}): Mailer {
  return {
    async send({ idempotencyKey, to, ...message }) {
      const settings = config();
      if (!settings) return;
      const response = await http(RESEND_URL, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${settings.RESEND_API_KEY}`,
          'content-type': 'application/json',
          'idempotency-key': idempotencyKey,
        },
        body: JSON.stringify({ from: settings.EMAIL_FROM, to: [to], ...message }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Resend answered ${response.status}`);
    },
  };
}
