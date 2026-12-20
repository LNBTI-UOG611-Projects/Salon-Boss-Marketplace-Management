import type { ReactNode } from 'react';
import { QcShell } from '@/components/qc/QcShell';
import './qc.css';

export default function QualityControlLayout({ children }: { children: ReactNode }) {
  return <QcShell>{children}</QcShell>;
}
