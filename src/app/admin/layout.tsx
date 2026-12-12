import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Admin | MYTH_GNSARI',
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
