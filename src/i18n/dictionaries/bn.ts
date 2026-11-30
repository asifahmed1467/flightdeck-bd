import { landing, privacy } from './bn/marketing';
import { errorCopy } from './error-copy';
import { featureError, offlinePage } from './bn/pwa';
import type { Dictionary } from '../dictionary';

import { failures, search } from './bn/search';
import { checkout, pass, result } from './bn/checkout';
import { seats } from './bn/seats';
import { fleet, profile, routeMap, trips } from './bn/tabs';

/**
 * Bangla dictionary. Same keys and placeholders as `en`.
 * Pending review by a native speaker (PLAN.md §9).
 */
export const bn: Dictionary = {
  meta: {
    description:
      'বাংলাদেশের আধুনিক অভ্যন্তরীণ ফ্লাইট বুকিং। ভাড়া মিলিয়ে দেখুন, ইন্টারঅ্যাকটিভ থ্রিডি কেবিনে নিজের আসন বেছে নিন, নিরাপদে টাকায় পরিশোধ করুন আর বোর্ডিং পাস রাখুন ফোনেই।',
    tagline: 'ভাড়া মিলিয়ে দেখুন, থ্রিডিতে নিজের আসন বেছে নিন, নিরাপদে টাকায় পরিশোধ করুন।',  },
  common: {
    skipToContent: 'মূল অংশে যান',
    homeLink: '{brand} হোম',
    language: 'ভাষা',
    languageNames: { en: 'English', bn: 'বাংলা' },
    currentLanguage: 'বর্তমান ভাষা: {language}',
    retry: errorCopy.bn.retry,
    goToBook: 'বুকিং-এ যান',
    comingNext: 'শীঘ্রই আসছে',
  },
  nav: {
    label: 'প্রধান',
    book: 'বুকিং',
    trips: 'যাত্রা',
    fleet: 'বিমানবহর',
    routes: 'রুট',
    profile: 'প্রোফাইল',
  },
  pages: {
    book: {
      title: 'ফ্লাইট বুক করুন',
      intro: 'বাংলাদেশের অভ্যন্তরীণ ফ্লাইট খুঁজুন, টাকায় ভাড়া তুলনা করুন আর থ্রিডিতে আপনার আসন বেছে নিন।',
      placeholderTitle: 'ফ্লাইট খোঁজার ব্যবস্থা তৈরি হচ্ছে',
      placeholderBody:
        'শীঘ্রই আপনি কোথা থেকে কোথায় যাবেন, তারিখ ও যাত্রীসংখ্যা বেছে নিতে পারবেন এবং ৩০ দিনের ভাড়ার তালিকা দেখতে পাবেন। এখনো কোনো ফ্লাইট সংযুক্ত হয়নি, তাই কোনো ফ্লাইট দেখানো হচ্ছে না।',
    },
    trips: {
      title: 'আপনার যাত্রা',
      intro: 'আসন্ন ও আগের যাত্রা, ফ্লাইটের সরাসরি অবস্থা আর অফলাইনেও কাজ করে এমন বোর্ডিং পাস।',
    },
    fleet: {
      title: 'আমাদের বিমানবহর',
      intro: 'থ্রিডিতে আমাদের বিমান ঘুরে দেখুন: কেবিনে হাঁটুন, আসন তুলনা করুন আর সবচেয়ে শান্ত সারিটি খুঁজে নিন।',
    },
    routes: {
      title: 'রুট',
      intro: 'বাংলাদেশের একটি অ্যানিমেটেড মানচিত্রে সব অভ্যন্তরীণ রুট, ফ্লাইটের সময় আর পথে যা দেখবেন।',
    },
    profile: {
      title: 'প্রোফাইল',
      intro: 'আপনার অ্যাকাউন্ট, সংরক্ষিত যাত্রী, আসনের পছন্দ আর ভাষা।',
      languageHeading: 'ভাষা',
      languageBody: 'পুরো অ্যাপের ভাষা বেছে নিন। আপনার পছন্দ এই ডিভাইসে মনে রাখা হবে।',
    },
  },
  hero: {
    loading: 'ফ্লাইটের দৃশ্য তৈরি হচ্ছে',
    tilt: 'ফোন কাত করে চারপাশ দেখুন',
    tiltDenied: 'মোশন অনুমতি বন্ধ আছে',
  },
  seatMap: {
    title: 'আসন বিন্যাস',
    gridLabel: 'আসন বিন্যাস, {count}টি আসন',
    capacity: '{count}টি আসন',
    front: 'উড়োজাহাজের সামনের দিক',
    keyboardHelp: 'এক আসন থেকে অন্য আসনে যেতে তীর বোতাম ব্যবহার করুন। আসন বেছে নিতে এন্টার বা স্পেস চাপুন।',
    columnRow: 'সারি',
    noSeat: 'কোনো আসন নেই',
    exitRow: 'জরুরি বহির্গমন সারি',
    seat: 'আসন {seat}',
    score: 'স্কোর {score}',
    classes: {
      LITE: 'ইকোনমি লাইট',
      STD: 'ইকোনমি স্ট্যান্ডার্ড',
      POSH: 'ইকোনমি পশ',
      BIZ: 'বিজনেস',
    },
    positions: {
      window: 'জানালার পাশে',
      middle: 'মাঝের',
      aisle: 'পথের পাশে',
    },
    status: {
      available: 'খালি',
      selected: 'আপনার বাছাই করা',
      held: 'অন্য যাত্রী ধরে রেখেছেন',
      heldByMe: 'আপনার জন্য ধরে রাখা',
      booked: 'বুক হয়ে গেছে',
      blocked: 'বিক্রির জন্য নয়',
    },
    legend: {
      classes: 'কেবিন শ্রেণি',
      status: 'আসনের অবস্থা',
    },
    unavailable: 'আসন {seat}: {status}।',
    maxReached: 'আপনি সর্বোচ্চ {max}টি আসন বেছে নিতে পারবেন। অন্যটি নিতে আগে একটি বাদ দিন।',
    chosen: 'আসন {seat} বেছে নেওয়া হয়েছে।',
    removed: 'আসন {seat} বাদ দেওয়া হয়েছে।',
  },
  auth: {
    fields: {
      nameEn: 'পূর্ণ নাম (ইংরেজিতে)',
      nameBn: 'বাংলায় নাম (ঐচ্ছিক)',
      email: 'ইমেইল',
      phone: 'মোবাইল নম্বর (ঐচ্ছিক)',
      password: 'পাসওয়ার্ড',
    },
    hints: {
      nameBn: 'বাংলা বোর্ডিং পাসে দেখানো হবে।',
      phone: 'বাংলাদেশের নম্বর, যেমন ০১৭১২৩৪৫৬৭৮।',
      password: 'অন্তত {min}টি অক্ষর।',
    },
    login: {
      title: 'লগ ইন করুন',
      intro: 'আবার স্বাগতম। আপনার পরের জানালার আসনটি অপেক্ষা করছে।',
      submit: 'লগ ইন',
      pending: 'লগ ইন হচ্ছে…',
      success: 'আবার স্বাগতম, {name}',
      switchPrompt: 'নতুন এসেছেন?',
      switchAction: 'অ্যাকাউন্ট খুলুন',
    },
    signup: {
      title: 'আপনার অ্যাকাউন্ট খুলুন',
      intro: 'দ্রুত বুক করুন, সব বোর্ডিং পাস এক জায়গায় রাখুন।',
      submit: 'অ্যাকাউন্ট খুলুন',
      pending: 'অ্যাকাউন্ট তৈরি হচ্ছে…',
      success: 'আপনার অ্যাকাউন্ট তৈরি, {name}',
      switchPrompt: 'আগে থেকেই অ্যাকাউন্ট আছে?',
      switchAction: 'লগ ইন করুন',
    },
    showPassword: 'দেখুন',
    checking: 'আপনার তথ্য যাচাই হচ্ছে',
    opening: 'বুকিং পাতা খোলা হচ্ছে',
    browse: 'অ্যাকাউন্ট ছাড়াই ফ্লাইট দেখুন',
    validation: {
      invalid: 'এই ঘরটি যাচাই করুন।',
      emailTaken: 'এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট আছে।',
      'auth.email.required': 'আপনার ইমেইল ঠিকানা লিখুন।',
      'auth.email.invalid': 'সঠিক ইমেইল ঠিকানা লিখুন, যেমন name@example.com।',
      'auth.email.tooLong': 'ইমেইল ঠিকানাটি অনেক বড়।',
      'auth.password.required': 'আপনার পাসওয়ার্ড লিখুন।',
      'auth.password.tooShort': 'অন্তত {min}টি অক্ষর দিন।',
      'auth.password.tooLong': 'পাসওয়ার্ডটি অনেক বড়।',
      'auth.name.required': 'আপনার নাম লিখুন।',
      'auth.name.tooLong': 'নামটি অনেক বড়।',
      'auth.phone.invalid': 'বাংলাদেশের মোবাইল নম্বর লিখুন, যেমন ০১৭১২৩৪৫৬৭৮।',
    },
    failures: {
      emailTaken: {
        title: 'আপনার অ্যাকাউন্ট আগেই আছে',
        body: 'এই ইমেইলে একটি অ্যাকাউন্ট আছে। লগ ইন করুন অথবা অন্য ইমেইল দিন।',
        action: 'লগ ইন পাতায় যান',
      },
      credentials: {
        title: 'লগ ইন করা যায়নি',
        body: 'ইমেইল বা পাসওয়ার্ড সঠিক নয়।',
      },
      rateLimited: {
        title: 'অনেকবার চেষ্টা হয়েছে',
        body: 'আবার চেষ্টা করার আগে কিছুক্ষণ অপেক্ষা করুন।',
        wait: '{seconds} সেকেন্ড পরে আবার চেষ্টা করুন।',
        ready: 'এখন আবার চেষ্টা করতে পারেন।',
      },
      validation: {
        title: 'আপনার তথ্য যাচাই করুন',
        body: 'কিছু তথ্য অনুপস্থিত বা সঠিক নয়।',
      },
      forbidden: {
        title: 'অনুরোধটি আটকানো হয়েছে',
        body: 'পাতাটি আবার লোড করে চেষ্টা করুন।',
      },
      offline: {
        title: 'আপনি অফলাইনে আছেন',
        body: 'আপনার লেখা তথ্য রয়ে গেছে। সংযোগ ফিরলে আবার চেষ্টা করুন।',
      },
      unavailable: {
        title: 'আমাদের সেবার সাথে যোগাযোগ করা যায়নি',
        body: 'কিছু হারায়নি। একটু পরে আবার চেষ্টা করুন।',
      },
    },
    account: {
      loading: 'আপনার অ্যাকাউন্ট দেখা হচ্ছে',
      signedIn: 'সাইন ইন করা আছে',
      phone: 'মোবাইল নম্বর',
      logout: 'লগ আউট',
      loggingOut: 'লগ আউট হচ্ছে…',
      logoutFailed: 'লগ আউট করা যায়নি। আবার চেষ্টা করুন।',
      loggedOut: 'আপনি লগ আউট করেছেন।',
      signedOutTitle: 'আপনি সাইন ইন করেননি',
      signedOutBody: 'ভ্রমণ ও বোর্ডিং পাস একসাথে রাখতে লগ ইন করুন বা অ্যাকাউন্ট খুলুন।',
      error: {
        title: 'অ্যাকাউন্ট পাওয়া যাচ্ছে না',
        body: 'আপনার অ্যাকাউন্ট যাচাই করা যায়নি। আবার চেষ্টা করুন।',
      },
    },
  },
  failures,
  search,
  seats,
  checkout,
  trips,
  fleet,
  routeMap,
  profile,
  result,
  pass,
  offlinePage,
  featureError,
  landing,
  privacy,
  states: {
    loading: 'লোড হচ্ছে…',
    error: errorCopy.bn.error,
    notFound: {
      title: 'পাতাটি পাওয়া যায়নি',
      body: 'এই পাতাটি নেই বা সরিয়ে নেওয়া হয়েছে। যেকোনো একটি ট্যাব বেছে নিন বা নতুন বুকিং শুরু করুন।',
    },
    offline: {
      title: 'আপনি অফলাইনে আছেন',
      body: 'সংযোগ ফিরে না আসা পর্যন্ত কিছু জিনিস লোড নাও হতে পারে।',
    },
  },
};
