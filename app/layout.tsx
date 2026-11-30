import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// Placeholder shell from task 0.1. experience-engineer replaces this in 0.3.
export const metadata: Metadata = {
  title: 'Nokshi Air',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
