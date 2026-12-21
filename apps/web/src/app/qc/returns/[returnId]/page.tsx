import { QcReturnCase } from '@/components/qc/QcScreens';

export default async function QcReturnCasePage({ params }: { params: Promise<{ returnId: string }> }) {
  const { returnId } = await params;
  return <QcReturnCase returnId={decodeURIComponent(returnId)} />;
}
