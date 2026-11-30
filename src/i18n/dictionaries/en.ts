/**
 * English dictionary. This is the reference shape: `bn` must have exactly
 * the same keys (enforced by the `Dictionary` type and dictionaries.test.ts).
 * Placeholders use `{name}` and are filled by `format()`.
 */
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
      placeholderTitle: 'Accounts are not open yet',
      placeholderBody:
        'Sign-in, saved passengers and seat preferences arrive in a later build. You can already change the language below.',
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
