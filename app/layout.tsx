import type { Metadata } from 'next';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';

export const metadata: Metadata = {
  title: 'SpaceThink — AI Knowledge Exploration',
  description: 'Explore beyond the conversation. Branch from AI conversations to investigate ideas, questions, and knowledge in a visual canvas.',
  applicationName: 'SpaceThink',
  icons: {
    icon: '/brand/favicon.svg',
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body suppressHydrationWarning>{children}<Analytics /></body></html>;
}
