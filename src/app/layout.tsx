import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/lexend';
import '@fontsource-variable/public-sans';
import './globals.css';

export const metadata: Metadata = {
  title: 'CivicPulse AI | Report a civic issue. Track who fixes it.',
  description:
    'Photograph a civic problem and CivicPulse AI identifies it, routes it to the responsible department, sets a deadline and keeps the outcome on a public ledger.',
  openGraph: {
    title: 'CivicPulse AI',
    description: 'Every report starts a public clock. Multimodal grievance triage with public accountability.',
    type: 'website',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0b4f9c',
};

// Applies the saved (or system) theme before first paint so there is no light flash in dark mode.
const themeScript = `(function(){try{var t=localStorage.getItem('cp_theme');var d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;if(d)document.documentElement.classList.add('dark');}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
