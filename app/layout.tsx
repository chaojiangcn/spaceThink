import type { Metadata } from 'next';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';

export const metadata: Metadata = {
  title: 'spaceThink — 把一次追问长成一棵知识树',
  description: '主干往下是课程，枝往右是好奇。用 AI 对话构建可分叉、可追溯的知识树。',
  applicationName: 'spaceThink',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body suppressHydrationWarning>{children}<Analytics /></body></html>;
}
