/** Where to go after logging in, e.g. back to the seat map. Only booking pages are allowed. */
const KEY = 'nokshi.returnTo';

export function rememberReturnPath(path: string): void {
  try {
    window.sessionStorage.setItem(KEY, path);
  } catch {
    // Storage blocked: the user lands on Book instead.
  }
}

export function takeReturnPath(): string | null {
  try {
    const path = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    return path?.startsWith('/book/') ? path : null;
  } catch {
    return null;
  }
}
