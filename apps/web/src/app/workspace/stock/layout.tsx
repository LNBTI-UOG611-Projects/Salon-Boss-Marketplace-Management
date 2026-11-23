import type { ReactNode } from 'react';
import { ThemeProvider } from '@/context/ThemeContext';
import './stock.css';

export default function StockLayout({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <div style={{ height: '100%', overflow: 'hidden' }}>{children}</div>
    </ThemeProvider>
  );
}
