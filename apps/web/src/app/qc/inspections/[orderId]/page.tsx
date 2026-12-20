import { QcOrderInspection } from '@/components/qc/QcScreens';

export default async function QcOrderInspectionPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  return <QcOrderInspection orderId={decodeURIComponent(orderId)} />;
}
