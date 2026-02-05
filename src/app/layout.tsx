import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '蝴蝶税务局 | FlapTax',
  description: '实时监控 BNB Chain 上的代币创建和税费流向',
  icons: {
    icon: '/logo2.png',
    apple: '/logo2.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">{children}</body>
    </html>
  );
}
