import type { ReactNode } from 'react';
import './stock.css';

export default function StockLayout({ children }: { children: ReactNode }) {
  return <div style={{ height: '100%', overflow: 'hidden' }}>{children}</div>;
}
