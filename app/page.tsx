import { redirect } from 'next/navigation';

/** "/" opens the app on the Book tab (a marketing landing page comes in Phase 7). */
export default function HomePage(): never {
  redirect('/book');
}
