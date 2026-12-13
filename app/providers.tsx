'use client';
import { LocaleProvider } from '@/lib/locale';
export default function Providers({children}:{children:React.ReactNode}){return <LocaleProvider>{children}</LocaleProvider>}
