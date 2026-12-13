'use client';

import { DELETION_KEEPS, DELETION_REMOVES, type DeletionBlockersDto } from '@bossone/shared';
import Link from 'next/link';
import { useState } from 'react';
import { Alert, Button, Card, Field, Icon, Input, Modal, PageHeader, Spinner } from '@/components/ui';
import { useT } from '@/i18n/provider';
import type { TKey } from '@/i18n/translate';
import { apiDownload, apiFetch } from '@/lib/api';
import { createClient } from '@/lib/supabase';
import { useAction, useApi } from '@/lib/use-api';

interface DataRequest {
  id: string;
  type: 'EXPORT' | 'DELETION';
  status: 'REQUESTED' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED';
  createdAt: string;
  completedAt: string | null;
}

const STORED = ['identity', 'contact', 'salons', 'orders'] as const;

/**
 * H22 - Privacy & data. "Download my data" gives a JSON file straight away. Deleting the account
 * needs the password and the word DELETE; personal data and files are removed, sessions end, and
 * orders, invoices and payment records are kept as financial records.
 */
export default function PrivacyPage() {
  const { t, locale } = useT();
  const requests = useApi<DataRequest[]>('/account/data-requests');
  const check = useApi<DeletionBlockersDto>('/account/privacy/deletion-check');
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState('');
  const [typed, setTyped] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const exporting = useAction();
  const del = useAction();

  async function exportData() {
    const ok = await exporting.run(async () => {
      await apiDownload('/account/privacy/export', 'bossone-my-data.json');
      return true;
    });
    if (ok) {
      setDone(t('privacy.exported'));
      void requests.reload();
    }
  }

  async function deleteAccount() {
    const ok = await del.run(async () => {
      await apiFetch('/account/privacy/delete-account', { method: 'POST', body: JSON.stringify({ password, confirm: typed }) });
      return true;
    });
    if (ok) {
      await createClient().auth.signOut({ scope: 'local' }).catch(() => undefined);
      window.location.replace('/?account=deleted');
    }
  }

  const blockers = check.data;
  return (
    <div className="space-y-space-lg">
      <PageHeader eyebrow={t('security.eyebrow')} title={t('privacy.title')} description={t('privacy.subtitle')} />
      {done && <Alert tone="success">{done}</Alert>}

      <Card title={t('privacy.storeTitle')}>
        {/* Phones: each row stacks as a small block; from sm up it is a normal table. */}
        <div className="sm:overflow-x-auto">
          <table className="w-full text-left text-body-md sm:min-w-[520px]">
            <thead className="hidden text-label-sm uppercase text-on-surface-variant sm:table-header-group">
              <tr><th className="py-2 pr-4">{t('privacy.colData')}</th><th className="py-2 pr-4">{t('privacy.colIncludes')}</th><th className="py-2">{t('privacy.colWhy')}</th></tr>
            </thead>
            <tbody>
              {STORED.map((k) => (
                <tr key={k} className="block border-t border-outline-variant/40 py-2 first:border-t-0 sm:table-row sm:py-0 sm:first:border-t">
                  <td className="block pr-4 text-label-lg sm:table-cell sm:py-2">{t(`privacy.store.${k}.name` as TKey)}</td>
                  <td className="block pr-4 sm:table-cell sm:py-2">{t(`privacy.store.${k}.includes` as TKey)}</td>
                  <td className="block text-body-sm text-on-surface-variant sm:table-cell sm:py-2 sm:text-body-md">{t(`privacy.store.${k}.why` as TKey)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-body-sm text-on-surface-variant">{t('privacy.privateFiles')}</p>
      </Card>

      <div className="grid gap-space-lg md:grid-cols-2">
        <Card title={t('privacy.exportTitle')} subtitle={t('privacy.exportText')}>
          {exporting.error && <div className="mb-3"><Alert tone="error">{exporting.error}</Alert></div>}
          <Button variant="secondary" icon="file_download" loading={exporting.busy} onClick={exportData}>{t('privacy.exportButton')}</Button>
        </Card>
        <Card title={t('privacy.deleteTitle')} subtitle={t('privacy.deleteText')}>
          {!blockers ? (
            check.error ? <Alert tone="error">{check.error}</Alert> : <Spinner />
          ) : !blockers.canDelete ? (
            <div className="space-y-2 text-body-sm">
              <Alert tone="warning">{t('privacy.blocked')}</Alert>
              <ul className="space-y-1">
                {blockers.openOrders.map((o) => (
                  <li key={o.id}><Link href={`/orders/${o.id}`} className="font-semibold text-brand-blue hover:underline">#{o.number}</Link> · {t(`orderStatus.${o.status}` as TKey)}</li>
                ))}
                {blockers.unpaidOrders.map((o) => (
                  <li key={o.id}><Link href={`/orders/${o.id}`} className="font-semibold text-brand-blue hover:underline">#{o.number}</Link> · {t('privacy.due', { amount: `LKR ${Number(o.due).toLocaleString('en-LK', { minimumFractionDigits: 2 })}` })}</li>
                ))}
                {blockers.pendingCancellations > 0 && <li>{t('privacy.pendingCancel', { count: blockers.pendingCancellations })}</li>}
              </ul>
            </div>
          ) : (
            <Button variant="danger" icon="delete_forever" onClick={() => setDeleting(true)}>{t('privacy.deleteButton')}</Button>
          )}
        </Card>
      </div>

      <Card title={t('privacy.historyTitle')}>
        {requests.error ? <Alert tone="error">{requests.error}</Alert> : !requests.data ? <Spinner /> : requests.data.length === 0 ? (
          <p className="text-body-md text-on-surface-variant">{t('privacy.noHistory')}</p>
        ) : (
          <ul className="divide-y divide-outline-variant/40">
            {requests.data.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-body-md">
                <span className="flex items-center gap-2"><Icon name={r.type === 'EXPORT' ? 'file_download' : 'delete'} /> {r.type === 'EXPORT' ? t('privacy.kindExport') : t('privacy.kindDelete')}</span>
                <span className="text-on-surface-variant">{new Date(r.createdAt).toLocaleDateString(locale === 'si' ? 'si-LK' : 'en-LK')} · {t(`privacy.status.${r.status}` as TKey)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal wide open={deleting} title={t('privacy.confirmTitle')} onClose={() => !del.busy && setDeleting(false)}>
        <div className="space-y-4 text-body-md">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-error-container/60 p-3">
              <p className="text-label-lg text-on-surface">{t('privacy.removed')}</p>
              <ul className="mt-1 list-disc pl-5 text-body-sm text-on-surface-variant">
                {DELETION_REMOVES.map((k) => <li key={k}>{t(`privacy.removes.${k}` as TKey)}</li>)}
              </ul>
            </div>
            <div className="rounded-xl bg-surface-container-low p-3">
              <p className="text-label-lg text-on-surface">{t('privacy.kept')}</p>
              <ul className="mt-1 list-disc pl-5 text-body-sm text-on-surface-variant">
                {DELETION_KEEPS.map((k) => <li key={k}>{t(`privacy.keeps.${k}` as TKey)}</li>)}
              </ul>
            </div>
          </div>
          <Field label={t('privacy.password')} required>
            {(id) => <Input id={id} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
          </Field>
          <Field label={t('privacy.typeDelete')} required>
            {(id) => <Input id={id} value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} placeholder="DELETE" />}
          </Field>
          {del.error && <Alert tone="error">{del.error}</Alert>}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" disabled={del.busy} onClick={() => setDeleting(false)}>{t('common.cancel')}</Button>
          <Button variant="danger" icon="delete_forever" loading={del.busy} disabled={!password || typed !== 'DELETE'} onClick={deleteAccount}>{t('privacy.deleteNow')}</Button>
        </div>
      </Modal>
    </div>
  );
}
