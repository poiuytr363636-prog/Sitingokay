import './styles.css';

export const metadata = {
  title: 'Orbit — пространство для общения',
  description: 'Общайтесь с друзьями в браузере и в Roblox.',
};

export default function RootLayout({ children }) {
  return <html lang="ru"><body>{children}</body></html>;
}
