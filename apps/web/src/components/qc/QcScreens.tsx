'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useState } from 'react';
import type { ReturnBoardDto, ReturnCaseDto } from '@bossone/shared';
import {
  qcApi,
  returnsApi,
  warehouseApi,
  type QcBoardDto,
  type QcOrderDetailDto,
  type StaffGoalsResponseDto,
} from '@/lib/warehouse-api';

function PageHeader({
  title,
  description,
  crumbs = [],
  actions,
}: {
  title: string;
  description?: string;
  crumbs?: string[];
  actions?: ReactNode;
}) {
  return (
    <div className="qc-page-header">
      <div>
        <div className="qc-breadcrumb">
          <span>BOSSONE.LK</span>
          {crumbs.map((crumb) => (
            <span key={crumb}>
              › <strong>{crumb}</strong>
            </span>
          ))}
        </div>
        <h1 className="qc-page-title">{title}</h1>
        {description && <p className="qc-page-description">{description}</p>}
      </div>
      {actions && <div className="qc-page-actions">{actions}</div>}
    </div>
  );
}

function Stat({
  label,
  value,
  note,
  icon,
  tone = 'blue',
}: {
  label: string;
  value: string;
  note: string;
  icon: string;
  tone?: 'blue' | 'green' | 'red' | 'amber';
}) {
  return (
    <div className="qc-stat">
      <div className="qc-stat-top">
        <div className="qc-stat-label">{label}</div>
        <div className={`qc-stat-icon ${tone}`}>{icon}</div>
      </div>
      <div className={`qc-stat-value ${tone}`}>{value}</div>
      <div className="qc-stat-note">{note}</div>
    </div>
  );
}

function Badge({ children, tone = 'blue' }: { children: ReactNode; tone?: 'blue' | 'green' | 'red' | 'amber' | 'navy' }) {
  return <span className={`qc-badge ${tone}`}>{children}</span>;
}

function Toast({ text, onClose }: { text: string; onClose: () => void }) {
  if (!text) return null;
  return (
    <div className="qc-toast" role="status" onClick={onClose}>
      {text} <span style={{ marginLeft: 10, opacity: 0.65 }}>×</span>
    </div>
  );
}

function useQcBoard() {
  const [board, setBoard] = useState<QcBoardDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setBoard(await qcApi.board());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { board, loading, error, reload };
}

/* ==========================================================================
 * 1. QC Dashboard
 * ========================================================================== */

export function QcDashboard() {
  const { board, loading, error } = useQcBoard();
  const [returns, setReturns] = useState<ReturnBoardDto | null>(null);

  useEffect(() => {
    void returnsApi.board({ status: 'RECEIVED' }).then(setReturns).catch(() => {});
  }, []);

  const st = board?.stats;

  return (
    <div className="qc-page">
      <PageHeader
        title="Quality Control Dashboard"
        description="Inspect packed orders, enforce Segregation of Duties, and verify customer returns against live PostgreSQL."
        crumbs={['Dashboard']}
        actions={
          <>
            <span className="qc-live">
              <i /> PostgreSQL Live
            </span>
            <Badge tone="green">QC Station Active</Badge>
          </>
        }
      />

      {error && <div className="qc-note" style={{ color: '#dc2626' }}>{error}</div>}

      <div className="qc-stat-grid">
        <Stat label="Awaiting inspection" value={st ? String(st.pendingCount) : '—'} note="Packed orders ready for QC" icon="⌛" tone="blue" />
        <Stat label="Reinspection required" value={st ? String(st.reinspectionCount) : '—'} note="Failed checks awaiting rework" icon="↻" tone="red" />
        <Stat label="Ready for handover" value={st ? String(st.handoverReadyCount) : '—'} note="QC_PASSED awaiting Deliverer" icon="⇢" tone="amber" />
        <Stat label="Passed today" value={st ? String(st.passedToday) : '—'} note={st ? `${st.passRatePercent}% pass rate` : 'Loading...'} icon="✓" tone="green" />
      </div>

      <div className="qc-grid-2">
        <section className="qc-card">
          <div className="qc-section-head">
            <div>
              <h2 className="qc-section-title">
                Customer Order Inspection Queue <Badge tone="navy">{board?.pending.length ?? 0} Ready</Badge>
              </h2>
              <p className="qc-section-subtitle">Orders picked & packed by Stock Manager awaiting QC certification.</p>
            </div>
            <Link href="/qc/inspections" className="qc-section-link">
              View all inspections →
            </Link>
          </div>
          <div className="qc-table-wrap">
            <table className="qc-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Salon / Branch</th>
                  <th>Units</th>
                  <th>Seal / Cartons</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading && !board ? (
                  <tr><td colSpan={5}>Loading QC queue...</td></tr>
                ) : !board?.pending.length ? (
                  <tr><td colSpan={5}>No orders awaiting QC inspection right now.</td></tr>
                ) : (
                  board.pending.slice(0, 6).map((ord) => (
                    <tr key={ord.orderId}>
                      <td>
                        <Link className="qc-order-link" href={`/qc/inspections/${ord.orderId}`}>
                          {ord.orderNumber}
                        </Link>
                      </td>
                      <td>
                        <span className="qc-cell-strong">{ord.customer}</span>
                        <span className="qc-cell-note">{ord.branch}</span>
                      </td>
                      <td>{ord.units}u ({ord.lines} SKUs)</td>
                      <td>
                        <Badge tone={ord.packed ? 'green' : 'amber'}>
                          {ord.packed ? `${ord.cartons} ctn · ${ord.sealId ?? 'Sealed'}` : 'Not sealed yet'}
                        </Badge>
                      </td>
                      <td>
                        <Link className="qc-btn soft" href={`/qc/inspections/${ord.orderId}`}>
                          Inspect →
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="qc-card">
          <div className="qc-section-head">
            <div>
              <h2 className="qc-section-title">Customer Return Inspections</h2>
              <p className="qc-section-subtitle">Verify returned units on dock for Stock Manager classification.</p>
            </div>
            <Link href="/qc/returns" className="qc-section-link">
              View all ({returns?.rows.length ?? 0}) →
            </Link>
          </div>
          <div className="qc-return-mini-list">
            {!returns?.rows.length ? (
              <div className="qc-empty">No returns waiting for QC verification.</div>
            ) : (
              returns.rows.slice(0, 5).map((item) => (
                <Link href={`/qc/returns/${item.id}`} className="qc-return-mini" key={item.id}>
                  <span className="qc-return-icon">↩</span>
                  <span className="qc-return-mini-copy">
                    <strong>{item.reference} · {item.orderNumber}</strong>
                    <small>{item.customer ?? 'Salon'} · {item.units} units received</small>
                  </span>
                  <Badge tone="amber">{item.status}</Badge>
                </Link>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

/* ==========================================================================
 * 2. Pending Order Inspections Queue
 * ========================================================================== */

export function QcInspectionQueue() {
  const { board, loading, error } = useQcBoard();
  const [query, setQuery] = useState('');

  const rows = (board?.pending ?? []).filter((o) =>
    `${o.orderNumber} ${o.customer} ${o.branch} ${o.sealId ?? ''}`.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="qc-page">
      <PageHeader
        title="Pending Order Inspections"
        description="Review packed customer orders waiting for 5-point wholesale QC certification."
        crumbs={['Dashboard', 'Order Inspections']}
        actions={<Badge tone="blue">{rows.length} orders staged</Badge>}
      />
      {error && <div className="qc-note" style={{ color: '#dc2626' }}>{error}</div>}
      <div className="qc-toolbar">
        <input
          className="qc-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search order #, salon, seal ID..."
        />
      </div>
      <section className="qc-card">
        <div className="qc-table-wrap">
          <table className="qc-table">
            <thead>
              <tr>
                <th>Order #</th>
                <th>Customer / Branch</th>
                <th>Units</th>
                <th>Packing Status</th>
                <th>Packed By</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading && !board ? (
                <tr><td colSpan={6}>Loading pending orders...</td></tr>
              ) : !rows.length ? (
                <tr><td colSpan={6}>No pending orders in queue.</td></tr>
              ) : (
                rows.map((ord) => (
                  <tr key={ord.orderId}>
                    <td>
                      <Link className="qc-order-link" href={`/qc/inspections/${ord.orderId}`}>
                        {ord.orderNumber}
                      </Link>
                    </td>
                    <td>
                      <span className="qc-cell-strong">{ord.customer}</span>
                      <span className="qc-cell-note">{ord.branch}</span>
                    </td>
                    <td>{ord.units}u ({ord.lines} SKUs)</td>
                    <td>
                      <Badge tone={ord.packed ? 'green' : 'amber'}>
                        {ord.packed ? `Sealed (${ord.sealId ?? 'OK'})` : 'Pending Packing'}
                      </Badge>
                    </td>
                    <td>{ord.packedBy ?? '—'}</td>
                    <td>
                      <Link className="qc-btn primary" href={`/qc/inspections/${ord.orderId}`}>
                        Open Inspection →
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/* ==========================================================================
 * 3. Order Quality Inspection Form (Live Submit -> QC_PASSED / FAILED)
 * ========================================================================== */

export function QcOrderInspection({ orderId }: { orderId: string }) {
  const [detail, setDetail] = useState<QcOrderDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [stickerRef, setStickerRef] = useState('');
  const [note, setNote] = useState('');
  const [lineState, setLineState] = useState<
    Record<
      string,
      { passedQty: number; failedQty: number; labelOk: boolean; quantityOk: boolean; sealOk: boolean; conditionOk: boolean; expiryOk: boolean; defectNote: string }
    >
  >({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await qcApi.orderDetail(orderId);
      setDetail(res);
      setStickerRef(`HOLO-${res.orderNumber.slice(-4)}`);
      const map: typeof lineState = {};
      for (const it of res.items) {
        map[it.orderItemId] = {
          passedQty: it.previous?.passedQty ?? it.collectedQty,
          failedQty: it.previous?.failedQty ?? 0,
          labelOk: it.previous?.labelOk ?? true,
          quantityOk: it.previous?.quantityOk ?? true,
          sealOk: it.previous?.sealOk ?? true,
          conditionOk: it.previous?.conditionOk ?? true,
          expiryOk: it.previous?.expiryOk ?? true,
          defectNote: it.previous?.defectNote ?? '',
        };
      }
      setLineState(map);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (result: 'PASSED' | 'FAILED') => {
    if (!detail) return;
    setBusy(true);
    setError(null);
    try {
      const lines = detail.items.map((it) => {
        const s = lineState[it.orderItemId];
        return {
          orderItemId: it.orderItemId,
          passedQty: result === 'PASSED' ? it.collectedQty : s?.passedQty ?? 0,
          failedQty: result === 'PASSED' ? 0 : Math.max(1, s?.failedQty ?? 1),
          labelOk: s?.labelOk ?? true,
          quantityOk: s?.quantityOk ?? true,
          sealOk: s?.sealOk ?? true,
          conditionOk: s?.conditionOk ?? true,
          expiryOk: s?.expiryOk ?? true,
          defectNote: s?.defectNote?.trim() || undefined,
        };
      });
      const res = await qcApi.submitInspection(detail.orderId, {
        result,
        stickerRef: result === 'PASSED' ? stickerRef.trim() || undefined : undefined,
        note: note.trim() || undefined,
        lines,
      });
      setDetail(res.detail);
      setToast(
        result === 'PASSED'
          ? `Order ${detail.orderNumber} passed QC and moved to QC_PASSED (ready for Deliverer handover)!`
          : `Order ${detail.orderNumber} failed QC — returned to Stock Manager for rework.`,
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="qc-page">
      <PageHeader
        title={detail ? `QC Inspection · ${detail.orderNumber}` : 'Order Quality Inspection'}
        description="Complete 5-point inspection and record QC_PASSED or FAILED directly in PostgreSQL."
        crumbs={['Dashboard', 'Order Inspections', detail?.orderNumber ?? orderId]}
        actions={
          <Link href="/qc/inspections" className="qc-btn">
            ← Back to Queue
          </Link>
        }
      />

      {error && <div className="qc-note" style={{ color: '#dc2626' }}>{error}</div>}
      {detail?.segregationBlocked && (
        <div className="qc-note" style={{ color: '#dc2626', fontWeight: 700 }}>
          ⚠ Segregation of Duties: You collected or packed this order, so another Quality Controller must inspect it.
        </div>
      )}

      {loading && !detail ? (
        <div className="qc-card qc-card-pad">Loading order details...</div>
      ) : detail ? (
        <div className="qc-stack">
          <div className="qc-card qc-inspection-summary">
            <div><span className="qc-eyebrow">ORDER</span><strong>{detail.orderNumber}</strong><Badge tone="blue">{detail.status}</Badge></div>
            <div><span className="qc-eyebrow">SALON</span><strong>{detail.customer}</strong><small>{detail.branch}</small></div>
            <div><span className="qc-eyebrow">PACKING</span><strong>{detail.packing ? `${detail.packing.cartons} ctn · ${detail.packing.sealId ?? 'No seal'}` : 'Not packed'}</strong></div>
            <div><span className="qc-eyebrow">PREPARED BY</span><strong>{detail.packing?.packedBy ?? detail.collectionOfficer ?? '—'}</strong></div>
          </div>

          <section className="qc-card qc-card-pad">
            <h2 className="qc-section-title">Line Item 5-Point Verification ({detail.items.length} SKUs)</h2>
            <div className="qc-table-wrap">
              <table className="qc-table">
                <thead>
                  <tr>
                    <th>SKU & Product</th>
                    <th>Collected</th>
                    <th>Passed</th>
                    <th>Failed</th>
                    <th>5-Point Checks (Label / Qty / Seal / Cond / Exp)</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((it) => {
                    const s = lineState[it.orderItemId];
                    if (!s) return null;
                    const toggle = (k: 'labelOk' | 'quantityOk' | 'sealOk' | 'conditionOk' | 'expiryOk') =>
                      setLineState((prev) => ({ ...prev, [it.orderItemId]: { ...s, [k]: !s[k] } }));
                    return (
                      <tr key={it.orderItemId}>
                        <td>
                          <span className="qc-cell-strong">{it.productName}</span>
                          <span className="qc-cell-note">{it.sku}</span>
                        </td>
                        <td><strong>{it.collectedQty}</strong></td>
                        <td>
                          <input
                            type="number"
                            min={0}
                            max={it.collectedQty}
                            className="qc-input"
                            style={{ width: 70 }}
                            value={s.passedQty}
                            onChange={(e) => {
                              const p = Math.max(0, Math.min(it.collectedQty, Number(e.target.value) || 0));
                              setLineState((prev) => ({ ...prev, [it.orderItemId]: { ...s, passedQty: p, failedQty: it.collectedQty - p } }));
                            }}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            min={0}
                            max={it.collectedQty}
                            className="qc-input"
                            style={{ width: 70 }}
                            value={s.failedQty}
                            onChange={(e) => {
                              const f = Math.max(0, Math.min(it.collectedQty, Number(e.target.value) || 0));
                              setLineState((prev) => ({ ...prev, [it.orderItemId]: { ...s, failedQty: f, passedQty: it.collectedQty - f } }));
                            }}
                          />
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12 }}>
                            {(['labelOk', 'quantityOk', 'sealOk', 'conditionOk', 'expiryOk'] as const).map((k) => (
                              <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                <input type="checkbox" checked={s[k]} onChange={() => toggle(k)} />
                                {k.replace('Ok', '')}
                              </label>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 12, marginTop: 14 }}>
              <div>
                <label className="qc-eyebrow">QC PASS STICKER REF</label>
                <input className="qc-input" style={{ width: '100%', marginTop: 4 }} value={stickerRef} onChange={(e) => setStickerRef(e.target.value)} />
              </div>
              <div>
                <label className="qc-eyebrow">INSPECTOR NOTE</label>
                <input className="qc-input" style={{ width: '100%', marginTop: 4 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Seal integrity & batch check remarks..." />
              </div>
            </div>

            {detail.status === 'PICKED' && !detail.segregationBlocked && (
              <div className="qc-inline-actions" style={{ marginTop: 14 }}>
                <button type="button" className="qc-btn danger" disabled={busy} onClick={() => void submit('FAILED')}>
                  Fail & Return to Stock Manager
                </button>
                <button type="button" className="qc-btn success" disabled={busy} onClick={() => void submit('PASSED')}>
                  {busy ? 'Recording...' : 'Pass Order & Issue QC Sticker →'}
                </button>
              </div>
            )}
          </section>
        </div>
      ) : null}
      <Toast text={toast} onClose={() => setToast('')} />
    </div>
  );
}

/* ==========================================================================
 * 4. Reinspections & 5. Handover
 * ========================================================================== */

export function QcReinspectionQueue() {
  const { board, loading } = useQcBoard();
  const rows = board?.reinspections ?? [];
  return (
    <div className="qc-page">
      <PageHeader title="Failed Inspections & Reinspection" description="Orders that failed QC and are awaiting rework or second pass." crumbs={['Dashboard', 'Reinspections']} />
      <section className="qc-card">
        <div className="qc-table-wrap">
          <table className="qc-table">
            <thead>
              <tr><th>Order</th><th>Customer</th><th>Last Failure Note</th><th>Action</th></tr>
            </thead>
            <tbody>
              {loading && !board ? <tr><td colSpan={4}>Loading...</td></tr> : !rows.length ? <tr><td colSpan={4}>No failed orders awaiting reinspection.</td></tr> : rows.map((r) => (
                <tr key={r.orderId}>
                  <td><Link className="qc-order-link" href={`/qc/inspections/${r.orderId}`}>{r.orderNumber}</Link></td>
                  <td>{r.customer}</td>
                  <td>{r.latestInspection?.note ?? 'Failed previous QC check'}</td>
                  <td><Link className="qc-btn primary" href={`/qc/inspections/${r.orderId}`}>Reinspect →</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function QcHandover() {
  const { board, loading } = useQcBoard();
  const rows = board?.handover ?? [];
  return (
    <div className="qc-page">
      <PageHeader title="Passed Orders & Handover" description="Orders certified QC_PASSED and ready for Deliverer pickup." crumbs={['Dashboard', 'Passed & Handover']} />
      <section className="qc-card">
        <div className="qc-table-wrap">
          <table className="qc-table">
            <thead>
              <tr><th>Order</th><th>Customer</th><th>QC Sticker</th><th>Status</th></tr>
            </thead>
            <tbody>
              {loading && !board ? <tr><td colSpan={4}>Loading...</td></tr> : !rows.length ? <tr><td colSpan={4}>No QC_PASSED orders awaiting handover.</td></tr> : rows.map((r) => (
                <tr key={r.orderId}>
                  <td><strong>{r.orderNumber}</strong></td>
                  <td>{r.customer} ({r.branch})</td>
                  <td><Badge tone="green">✓ {r.latestInspection?.stickerRef ?? 'CERTIFIED'}</Badge></td>
                  <td><Badge tone="blue">{r.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/* ==========================================================================
 * 6. Customer Return Inspections (QC06 & QC07/08)
 * ========================================================================== */

export function QcReturnQueue() {
  const [board, setBoard] = useState<ReturnBoardDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void returnsApi.board({ status: 'ALL' }).then(setBoard).finally(() => setLoading(false));
  }, []);

  const rows = (board?.rows ?? []).filter((r) => r.status === 'RECEIVED' || r.status === 'QC_VERIFIED');

  return (
    <div className="qc-page">
      <PageHeader title="Customer Return Inspections" description="Verify physical condition of returned goods before Stock Manager classification." crumbs={['Dashboard', 'Return Inspections']} />
      <section className="qc-card">
        <div className="qc-table-wrap">
          <table className="qc-table">
            <thead>
              <tr><th>RMA</th><th>Order</th><th>Customer</th><th>Units</th><th>Status</th><th>Action</th></tr>
            </thead>
            <tbody>
              {loading ? <tr><td colSpan={6}>Loading returns...</td></tr> : !rows.length ? <tr><td colSpan={6}>No returns currently in QC queue.</td></tr> : rows.map((r) => (
                <tr key={r.id}>
                  <td><Link className="qc-order-link" href={`/qc/returns/${r.id}`}>{r.reference}</Link></td>
                  <td>{r.orderNumber}</td>
                  <td>{r.customer ?? 'Salon'}</td>
                  <td>{r.units}</td>
                  <td><Badge tone={r.status === 'RECEIVED' ? 'amber' : 'green'}>{r.status}</Badge></td>
                  <td><Link className="qc-btn primary" href={`/qc/returns/${r.id}`}>{r.status === 'RECEIVED' ? 'Verify Return →' : 'View'}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function QcReturnCase({ returnId }: { returnId: string }) {
  const [rc, setRc] = useState<ReturnCaseDto | null>(null);
  const [good, setGood] = useState(0);
  const [damaged, setDamaged] = useState(0);
  const [review, setReview] = useState(0);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void returnsApi
      .getOne(returnId)
      .then((res) => {
        setRc(res);
        const first = res.lines[0];
        if (first) {
          setGood(first.qcGoodQty ?? first.requestedQty);
          setDamaged(first.qcDamagedQty ?? 0);
          setReview(first.qcReviewQty ?? 0);
        }
        setNote(res.qcNote ?? '');
      })
      .catch((e) => setError((e as Error).message));
  }, [returnId]);

  const submitVerify = async () => {
    if (!rc || !rc.lines[0]) return;
    const total = good + damaged + review;
    setBusy(true);
    setError(null);
    try {
      const updated = await returnsApi.qcVerify(rc.id, {
        lines: [
          {
            orderItemId: rc.lines[0].orderItemId,
            verifiedQty: total,
            qcGoodQty: good,
            qcDamagedQty: damaged,
            qcReviewQty: review,
            note: note.trim() || undefined,
          },
        ],
        note: note.trim() || undefined,
      });
      setRc(updated);
      setToast(`${updated.reference} verified! Now queued for Stock Manager classification.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="qc-page">
      <PageHeader
        title={rc ? `Return Verification · ${rc.reference}` : 'Return Verification'}
        crumbs={['Dashboard', 'Return Inspections', rc?.reference ?? returnId]}
        actions={<Link href="/qc/returns" className="qc-btn">← Back to Return Queue</Link>}
      />
      {error && <div className="qc-note" style={{ color: '#dc2626' }}>{error}</div>}
      {rc && rc.lines[0] && (
        <section className="qc-card qc-card-pad">
          <h2 className="qc-section-title">{rc.lines[0].productName} ({rc.lines[0].sku})</h2>
          <p className="qc-section-subtitle">
            Order {rc.orderNumber} · Status: <strong>{rc.status}</strong> · Customer reported {rc.lines[0].requestedQty} units
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginTop: 14 }}>
            <div>
              <label className="qc-eyebrow">Good (Sellable)</label>
              <input type="number" min={0} className="qc-input" style={{ width: '100%' }} value={good} onChange={(e) => setGood(Math.max(0, Number(e.target.value) || 0))} />
            </div>
            <div>
              <label className="qc-eyebrow">Damaged</label>
              <input type="number" min={0} className="qc-input" style={{ width: '100%' }} value={damaged} onChange={(e) => setDamaged(Math.max(0, Number(e.target.value) || 0))} />
            </div>
            <div>
              <label className="qc-eyebrow">Needs Review</label>
              <input type="number" min={0} className="qc-input" style={{ width: '100%' }} value={review} onChange={(e) => setReview(Math.max(0, Number(e.target.value) || 0))} />
            </div>
          </div>
          <div style={{ marginTop: 12 }}>
            <label className="qc-eyebrow">QC Inspection Findings</label>
            <textarea className="qc-textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Record seal condition and physical findings..." />
          </div>
          {rc.status === 'RECEIVED' ? (
            <button type="button" className="qc-btn primary" disabled={busy} onClick={() => void submitVerify()} style={{ marginTop: 12 }}>
              {busy ? 'Submitting...' : 'Submit QC Verification to Stock Manager →'}
            </button>
          ) : (
            <div className="qc-note" style={{ marginTop: 12 }}>Already verified ({rc.status}).</div>
          )}
        </section>
      )}
      <Toast text={toast} onClose={() => setToast('')} />
    </div>
  );
}

/* ==========================================================================
 * 7. QC Reports, Activity, Goals & Goal History
 * ========================================================================== */

export function QcReports() {
  const { board } = useQcBoard();
  const st = board?.stats;
  return (
    <div className="qc-page">
      <PageHeader title="QC Reports & Performance" description="Live inspection metrics computed from PostgreSQL." crumbs={['Compliance & Audits', 'QC Reports']} />
      <div className="qc-stat-grid">
        <Stat label="Passed today" value={st ? String(st.passedToday) : '—'} note="Certified orders" icon="✓" tone="green" />
        <Stat label="Failed today" value={st ? String(st.failedToday) : '—'} note="Returned for rework" icon="↻" tone="red" />
        <Stat label="First-pass rate" value={st ? `${st.passRatePercent}%` : '—'} note="Live ratio" icon="◎" tone="blue" />
        <Stat label="Returns awaiting QC" value={st ? String(st.returnsAwaitingQc) : '—'} note="At dock intake" icon="↩" tone="amber" />
      </div>
    </div>
  );
}

export function QcActivity() {
  const { board, loading } = useQcBoard();
  const rows = board?.history ?? [];
  return (
    <div className="qc-page">
      <PageHeader title="QC Activity & Audit History" description="Chronological history of all QC inspections recorded in PostgreSQL." crumbs={['Compliance & Audits', 'Activity History']} />
      <section className="qc-card">
        <div className="qc-table-wrap">
          <table className="qc-table">
            <thead>
              <tr><th>Ref</th><th>Order</th><th>Customer</th><th>Inspector</th><th>Result</th><th>Units (Pass/Fail)</th></tr>
            </thead>
            <tbody>
              {loading && !board ? <tr><td colSpan={6}>Loading...</td></tr> : !rows.length ? <tr><td colSpan={6}>No QC inspections recorded yet.</td></tr> : rows.map((h) => (
                <tr key={h.id}>
                  <td><strong>{h.reference}</strong></td>
                  <td>{h.orderNumber}</td>
                  <td>{h.customer}</td>
                  <td>{h.inspector}</td>
                  <td><Badge tone={h.result === 'PASSED' ? 'green' : 'red'}>{h.result}</Badge></td>
                  <td>{h.passedUnits} / {h.failedUnits}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function QcGoals() {
  const [data, setData] = useState<StaffGoalsResponseDto | null>(null);
  useEffect(() => {
    void warehouseApi.myGoals().then(setData).catch(() => {});
  }, []);
  const active = (data?.items ?? []).filter((g) => g.status === 'ACTIVE' || g.status === 'OVERDUE');
  return (
    <div className="qc-page">
      <PageHeader title="My Assigned Goals" description="Owner-assigned QC targets tracked from live inspection records." crumbs={['Goals & Targets']} />
      <section className="qc-card qc-card-pad">
        {!active.length ? <div className="qc-empty">No active QC goals assigned.</div> : active.map((g) => (
          <div key={g.id} style={{ padding: '12px 0', borderBottom: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <strong>{g.reference} · {g.name}</strong>
              <Badge tone="blue">{g.current} / {g.target} ({g.progressPercent}%)</Badge>
            </div>
            <div className="qc-progress" style={{ marginTop: 8 }}><span style={{ width: `${g.progressPercent}%` }} /></div>
          </div>
        ))}
      </section>
    </div>
  );
}

export function QcGoalHistory() {
  const [data, setData] = useState<StaffGoalsResponseDto | null>(null);
  useEffect(() => {
    void warehouseApi.myGoals().then(setData).catch(() => {});
  }, []);
  const closed = (data?.items ?? []).filter((g) => g.status === 'COMPLETED' || g.status === 'NOT_COMPLETED');
  return (
    <div className="qc-page">
      <PageHeader title="Goal History & Performance" description="Closed QC performance goals and Owner feedback." crumbs={['Goals & Targets', 'History']} />
      <section className="qc-card qc-card-pad">
        {!closed.length ? <div className="qc-empty">No closed QC goals yet.</div> : closed.map((g) => (
          <div key={g.id} style={{ padding: '10px 0', borderBottom: '1px solid #e2e8f0' }}>
            <strong>{g.reference} · {g.name}</strong> — {g.status} ({g.current}/{g.target})
          </div>
        ))}
      </section>
    </div>
  );
}
