/** Crash copy on its own, so the root error boundary does not ship whole dictionaries. */
export const errorCopy = {
  en: {
    retry: 'Try again',
    error: {
      title: 'Something went wrong',
      body: 'This page could not be shown. Your bookings are safe. Please try again.',
      reference: 'Reference: {digest}',
    },
  },
  bn: {
    retry: 'আবার চেষ্টা করুন',
    error: {
      title: 'কিছু একটা সমস্যা হয়েছে',
      body: 'পাতাটি দেখানো যায়নি। আপনার বুকিং নিরাপদ আছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
      reference: 'রেফারেন্স: {digest}',
    },
  },
} as const;
