import type { Metadata } from 'next';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';
import Providers from './providers';

export const metadata: Metadata = {
  title: 'SpaceThink — AI Knowledge Exploration',
  description: 'Follow every new question without losing your original thread. Branch from AI responses to explore ideas independently in a visual knowledge space.',
  applicationName: 'SpaceThink',
  icons: {
    icon: [
      { url: '/brand/favicon.png', sizes: '64x64', type: 'image/png' },
      { url: '/brand/Cutie-Boo-Icon.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/brand/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body suppressHydrationWarning><Providers>{children}</Providers><Analytics /></body></html>;
}
