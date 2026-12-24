import './styles.css';

export const metadata = {
  title: 'Orbit — панель чата',
  description: 'Панель администратора чата Orbit.',
  robots: { index: false, follow: false },
  icons: { icon: '/icon.svg' },
};

export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#141415' };

export default function RootLayout({ children }) {
  return <html lang="ru"><body>{children}</body></html>;
}
