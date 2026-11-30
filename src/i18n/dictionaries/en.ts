/**
 * English dictionary. This is the reference shape: `bn` must have exactly
 * the same keys (enforced by the `Dictionary` type and dictionaries.test.ts).
 * Placeholders use `{name}` and are filled by `format()`.
 */
import { failures, search } from './en/search';
import { checkout, pass, result } from './en/checkout';
import { seats } from './en/seats';

export const en = {
  meta: {
    description:
      'Book domestic flights across Bangladesh and preview your seat, your window view and your boarding pass before you pay.',
  },
  common: {
    skipToContent: 'Skip to main content',
    homeLink: '{brand} home',
    language: 'Language',
    languageNames: { en: 'English', bn: 'বাংলা' },
    currentLanguage: 'Current language: {language}',
    retry: 'Try again',
    goToBook: 'Go to Book',
    comingNext: 'Coming next',
  },
  nav: {
    label: 'Main',
    book: 'Book',
    trips: 'Trips',
    fleet: 'Fleet',
    routes: 'Routes',
    profile: 'Profile',
  },
  pages: {
    book: {
      title: 'Book a flight',
      intro: 'Search domestic flights across Bangladesh, compare fares in taka and pick your seat in 3D.',
      placeholderTitle: 'Flight search is being built',
      placeholderBody:
        'Soon you will choose where you are flying from and to, pick a date and the number of passengers, and see a 30-day fare strip. No flights are shown yet because none are connected.',
    },
    trips: {
      title: 'Your trips',
      intro: 'Upcoming and past trips, live flight status and boarding passes that work offline.',
      placeholderTitle: 'No trips to show yet',
      placeholderBody:
        'Booking is not open yet, so there is nothing here. Once you book, your trips and boarding passes will appear on this page.',
    },
    fleet: {
      title: 'Our fleet',
      intro: 'Explore our aircraft in 3D: walk the cabin, compare seats and find the quietest row.',
      placeholderTitle: 'The 3D fleet explorer is being built',
      placeholderBody:
        'You will be able to orbit each aircraft, peel back the roof to see the cabin and read its specifications here.',
    },
    routes: {
      title: 'Routes',
      intro:
        'Every domestic route on one animated map of Bangladesh, with flight times and what you will see on the way.',
      placeholderTitle: 'The route map is being built',
      placeholderBody:
        'Route data is not connected yet. When it is, the map will show each route, its flight time and the sights from the window.',
    },
    profile: {
      title: 'Profile',
      intro: 'Your account, saved passengers, seat preferences and language.',
      later: 'Saved passengers and seat preferences arrive in a later build.',
      languageHeading: 'Language',
      languageBody: 'Choose the language for the whole app. Your choice is remembered on this device.',
    },
  },
  hero: {
    loading: 'Preparing the flight view',
    tilt: 'Tilt to look around',
    tiltDenied: 'Motion access is off',
  },
  seatMap: {
    title: 'Seat map',
    gridLabel: 'Seat map, {count} seats',
    capacity: '{count} seats',
    front: 'Front of the aircraft',
    keyboardHelp: 'Use the arrow keys to move between seats. Press Enter or Space to choose one.',
    columnRow: 'Row',
    noSeat: 'No seat',
    exitRow: 'exit row',
    seat: 'Seat {seat}',
    score: 'score {score}',
    classes: {
      LITE: 'Economy Lite',
      STD: 'Economy Standard',
      POSH: 'Economy Posh',
      BIZ: 'Business',
    },
    positions: {
      window: 'window',
      middle: 'middle',
      aisle: 'aisle',
    },
    status: {
      available: 'available',
      selected: 'selected',
      held: 'held by another passenger',
      heldByMe: 'held for you',
      booked: 'taken',
      blocked: 'not for sale',
    },
    legend: {
      classes: 'Cabin classes',
      status: 'Seat states',
    },
    unavailable: 'Seat {seat} is {status}.',
    maxReached: 'You can choose up to {max} seats. Remove one to choose another.',
    chosen: 'Seat {seat} selected.',
    removed: 'Seat {seat} removed.',
  },
  auth: {
    fields: {
      nameEn: 'Full name (in English)',
      nameBn: 'Name in Bangla (optional)',
      email: 'Email',
      phone: 'Mobile number (optional)',
      password: 'Password',
    },
    hints: {
      nameBn: 'Shown on Bangla boarding passes.',
      phone: 'A Bangladesh number, for example 01712345678.',
      password: 'At least {min} characters.',
    },
    login: {
      title: 'Log in',
      intro: 'Welcome back. Your next window seat is waiting.',
      submit: 'Log in',
      pending: 'Logging in…',
      success: 'Welcome back, {name}',
      switchPrompt: 'New here?',
      switchAction: 'Create an account',
    },
    signup: {
      title: 'Create your account',
      intro: 'Book faster and keep your boarding passes in one place.',
      submit: 'Create account',
      pending: 'Creating your account…',
      success: 'Your account is ready, {name}',
      switchPrompt: 'Already have an account?',
      switchAction: 'Log in instead',
    },
    showPassword: 'Show',
    checking: 'Checking your details',
    opening: 'Opening Book',
    browse: 'Browse flights without an account',
    validation: {
      invalid: 'Please check this field.',
      emailTaken: 'This email already has an account.',
      'auth.email.required': 'Enter your email address.',
      'auth.email.invalid': 'Enter a valid email address, like name@example.com.',
      'auth.email.tooLong': 'This email address is too long.',
      'auth.password.required': 'Enter your password.',
      'auth.password.tooShort': 'Use at least {min} characters.',
      'auth.password.tooLong': 'This password is too long.',
      'auth.name.required': 'Enter your name.',
      'auth.name.tooLong': 'This name is too long.',
      'auth.phone.invalid': 'Enter a Bangladesh mobile number, like 01712345678.',
    },
    failures: {
      emailTaken: {
        title: 'You already have an account',
        body: 'An account with this email exists. Log in with it, or use another email.',
        action: 'Go to log in',
      },
      credentials: {
        title: 'Could not log in',
        body: 'The email or password is incorrect.',
      },
      rateLimited: {
        title: 'Too many attempts',
        body: 'Please wait before you try again.',
        wait: 'Try again in {seconds} seconds.',
        ready: 'You can try again now.',
      },
      validation: {
        title: 'Please check your details',
        body: 'Some information is missing or not valid.',
      },
      forbidden: {
        title: 'Request blocked',
        body: 'Reload this page and try again.',
      },
      offline: {
        title: 'You are offline',
        body: 'Your details are still here. Try again when your connection is back.',
      },
      unavailable: {
        title: 'We could not reach our service',
        body: 'Nothing was lost. Please try again in a moment.',
      },
    },
    account: {
      loading: 'Checking your account',
      signedIn: 'Signed in',
      phone: 'Mobile number',
      logout: 'Log out',
      loggingOut: 'Logging out…',
      logoutFailed: 'Could not log you out. Please try again.',
      loggedOut: 'You are logged out.',
      signedOutTitle: 'You are not signed in',
      signedOutBody: 'Log in or create an account to keep your trips and boarding passes together.',
      error: {
        title: 'Account not available',
        body: 'We could not check your account. Please try again.',
      },
    },
  },
  failures,
  search,
  seats,
  checkout,
  result,
  pass,
  states: {
    loading: 'Loading…',
    error: {
      title: 'Something went wrong',
      body: 'This page could not be shown. Your bookings are safe. Please try again.',
      reference: 'Reference: {digest}',
    },
    notFound: {
      title: 'Page not found',
      body: 'This page does not exist or has moved. Try one of the tabs or start a new booking.',
    },
    offline: {
      title: 'You are offline',
      body: 'Some things may not load until your connection is back.',
    },
  },
} as const;
