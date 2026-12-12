import type { Metadata } from 'next';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Cutie Boo — AI Knowledge Exploration',
  description: 'Explore beyond the conversation. Branch from AI conversations to investigate ideas, questions, and knowledge in a visual canvas.',
  applicationName: 'Cutie Boo',
  icons: {
    icon: '/brand/favicon.png',
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body suppressHydrationWarning>{children}<Analytics /></body></html>;
}
