'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReturnBoardDto, ReturnCaseDto } from '@bossone/shared';
import {
  qcApi,
  returnsApi,
  type QcBoardDto,
  type QcOrderDetailDto,
  type QcQuarantineBoardDto,
  type QcQuarantineLotDto,
  type StaffGoalsResponseDto,
} from '@/lib/warehouse-api';

function notifyQcBoardUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('qc-board-updated'));
  }
}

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
  const { board, loading, error, reload } = useQcBoard();
  const [returns, setReturns] = useState<ReturnBoardDto | null>(null);

  useEffect(() => {
    void returnsApi.board({ status: 'RECEIVED' }).then(setReturns).catch(() => {});
  }, []);

  const st = board?.stats;
  const qLots = board?.quarantineLots ?? [];

  return (
    <div className="qc-page">
      <PageHeader
        title="Quality Control Dashboard"
        description="Inspect packed customer orders, verify customer returns, and clear or reject quarantined warehouse stock."
        crumbs={['Dashboard']}
        actions={
          <>
            <button type="button" className="qc-btn" onClick={() => void reload()}>
              ↻ Refresh
            </button>
            <span className="qc-live">
              <i /> Station Online
            </span>
            <Badge tone="green">QC Bay Active</Badge>
          </>
        }
      />

      {error && <div className="qc-note" style={{ color: '#dc2626' }}>{error}</div>}

      <div className="qc-stat-grid">
        <Stat label="Awaiting inspection" value={st ? String(st.pendingCount) : '—'} note="Packed orders ready for QC" icon="⌛" tone="blue" />
        <Stat label="Quarantine lots" value={st ? String(st.quarantineLotsCount) : '—'} note={st ? `${st.quarantineUnitsTotal} units awaiting QC clearance` : 'Loading...'} icon="⚑" tone="amber" />
        <Stat label="Reinspection queue" value={st ? String(st.reinspectionCount) : '—'} note="Failed checks / rework loop" icon="↻" tone="red" />
        <Stat label="Passed & handover" value={st ? String(st.handoverReadyCount) : '—'} note={st ? `${st.passedToday} passed today (${st.passRatePercent}%)` : 'Loading...'} icon="✓" tone="green" />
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
                          {ord.packed ? `${ord.cartons} ctn · ${ord.sealId ?? 'Sealed'}` : 'Awaiting Packing Seal'}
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
              <h2 className="qc-section-title">Returns & Quarantine Queue</h2>
              <p className="qc-section-subtitle">Customer returns & quarantined warehouse SKUs awaiting QC.</p>
            </div>
            <Link href="/qc/quarantine" className="qc-section-link">
              Open Quarantine Lots →
            </Link>
          </div>
          <div className="qc-return-mini-list">
            {qLots.map((lot) => (
              <Link href="/qc/quarantine" className="qc-return-mini" key={lot.variantId}>
                <span className="qc-return-icon">⚑</span>
                <span className="qc-return-mini-copy">
                  <strong>{lot.sku} · {lot.productName}</strong>
                  <small>{lot.quarantinedQty} quarantined units · {lot.location}</small>
                </span>
                <Badge tone="amber">Quarantine Hold</Badge>
              </Link>
            ))}
            {(returns?.rows ?? []).slice(0, 4).map((item) => (
              <Link href={`/qc/returns/${item.id}`} className="qc-return-mini" key={item.id}>
                <span className="qc-return-icon">↩</span>
                <span className="qc-return-mini-copy">
                  <strong>{item.reference} · {item.orderNumber}</strong>
                  <small>{item.customer ?? 'Salon'} · {item.units} units received</small>
                </span>
                <Badge tone="blue">Customer Return</Badge>
              </Link>
            ))}
            {qLots.length === 0 && !(returns?.rows.length) && (
              <div className="qc-empty">No returns or quarantine lots awaiting QC right now.</div>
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
  const searchParams = useSearchParams();
  const { board, loading, error } = useQcBoard();
  const [query, setQuery] = useState(() => searchParams.get('q') ?? '');

  useEffect(() => {
    const uq = searchParams.get('q');
    if (uq !== null) setQuery(uq);
  }, [searchParams]);

  const rows = (board?.pending ?? []).filter((o) =>
    `${o.orderNumber} ${o.customer} ${o.branch} ${o.sealId ?? ''}`.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="qc-page">
      <PageHeader
        title="Pending Order Inspections"
        description="Review packed customer orders transferred from Stock Manager Order Preparation."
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
                <th>Prepared By</th>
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
                        {ord.packed ? `At QC Bay (${ord.cartons} ctn · ${ord.sealId ?? 'Sealed'})` : 'Awaiting Stock Packing'}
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
  const submittingRef = useRef(false);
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
      setStickerRef(
        res.inspections.find((i) => i.result === 'PASSED')?.stickerRef ??
          `HOLO-${new Date().getFullYear()}-${res.orderNumber.slice(-4)}`,
      );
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

  const hasFailedUnits = detail
    ? detail.items.some((it) => {
        const s = lineState[it.orderItemId];
        return (s?.failedQty ?? 0) > 0 || (s?.passedQty ?? it.collectedQty) !== it.collectedQty;
      })
    : false;

  const hasUncheckedCriteria = detail
    ? detail.items.some((it) => {
        const s = lineState[it.orderItemId];
        return s ? !(s.labelOk && s.quantityOk && s.sealOk && s.conditionOk && s.expiryOk) : false;
      })
    : false;

  const cannotPassOrder = hasFailedUnits || hasUncheckedCriteria;

  const submit = async (result: 'PASSED' | 'FAILED') => {
    if (!detail || submittingRef.current) return;
    if (result === 'PASSED' && cannotPassOrder) {
      setError(
        'Cannot Pass Order while failed/defective units are recorded or any 5-point check is unchecked. Use "Fail → Return to Stock Manager" instead.',
      );
      return;
    }
    if (result === 'FAILED') {
      if (!cannotPassOrder) {
        setError('Enter the failed unit quantity (or uncheck the failed 5-point check) before failing this order.');
        return;
      }
      if (!note.trim()) {
        setError('Please enter an inspector failure reason/note so Stock Manager knows what to rework.');
        return;
      }
    }
    submittingRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const lines = detail.items.map((it) => {
        const s = lineState[it.orderItemId];
        const failed = s?.failedQty ?? 0;
        const passed = s?.passedQty ?? Math.max(0, it.collectedQty - failed);
        return {
          orderItemId: it.orderItemId,
          passedQty: passed,
          failedQty: failed,
          labelOk: s?.labelOk ?? true,
          quantityOk: s?.quantityOk ?? true,
          sealOk: s?.sealOk ?? (failed === 0),
          conditionOk: s?.conditionOk ?? true,
          expiryOk: s?.expiryOk ?? true,
          defectNote: s?.defectNote?.trim() || (result === 'FAILED' && failed > 0 ? note.trim() : undefined),
        };
      });
      const res = await qcApi.submitInspection(detail.orderId, {
        result,
        stickerRef: result === 'PASSED' ? stickerRef.trim() || undefined : undefined,
        note: note.trim() || undefined,
        lines,
      });
      setDetail(res.detail);
      const savedSticker = res.detail.inspections.find((i) => i.result === 'PASSED')?.stickerRef;
      if (savedSticker) setStickerRef(savedSticker);
      notifyQcBoardUpdated();
      setToast(
        result === 'PASSED'
          ? `✓ Order ${detail.orderNumber} certified QC_PASSED! Moved to Passed & Handover (and updated in Stock Manager).`
          : `⚠ Order ${detail.orderNumber} FAILED QC — unlocked in Stock Manager Order Preparation for rework, exception raised, and defective units moved to Quarantine!`,
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="qc-page">
      <PageHeader
        title={detail ? `QC Inspection · ${detail.orderNumber}` : 'Order Quality Inspection'}
        description="Complete 5-point inspection. Passing moves order to Deliverer Handover; Failing sends order back to Stock Manager Order Preparation & quarantines defective units."
        crumbs={['Dashboard', 'Order Inspections', detail?.orderNumber ?? orderId]}
        actions={
          <Link href="/qc/inspections" className="qc-btn">
            ← Back to Queue
          </Link>
        }
      />

      {error && <div className="qc-note" style={{ color: '#dc2626', fontWeight: 700 }}>{error}</div>}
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
            <div><span className="qc-eyebrow">ORDER</span><strong>{detail.orderNumber}</strong><Badge tone={detail.status === 'QC_PASSED' ? 'green' : 'blue'}>{detail.status}</Badge></div>
            <div><span className="qc-eyebrow">SALON</span><strong>{detail.customer}</strong><small>{detail.branch}</small></div>
            <div><span className="qc-eyebrow">PACKING</span><strong>{detail.packing ? `${detail.packing.cartons} ctn · ${detail.packing.sealId ?? 'No seal'} (${detail.packing.status})` : 'Not packed'}</strong></div>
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
                    <th>Failed (→ Quarantine)</th>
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
                            style={{ width: 68, minWidth: 68 }}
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
                            style={{ width: 68, minWidth: 68 }}
                            value={s.failedQty}
                            onChange={(e) => {
                              const f = Math.max(0, Math.min(it.collectedQty, Number(e.target.value) || 0));
                              setLineState((prev) => ({ ...prev, [it.orderItemId]: { ...s, failedQty: f, passedQty: it.collectedQty - f } }));
                            }}
                          />
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', fontSize: 12 }}>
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
                <input
                  className="qc-input qc-input-readonly"
                  readOnly
                  title="Automatically assigned holographic sticker reference upon QC Pass"
                  style={{ width: '100%', marginTop: 4 }}
                  value={cannotPassOrder ? '—' : stickerRef}
                />
              </div>
              <div>
                <label className="qc-eyebrow">INSPECTOR NOTE (REQUIRED ON FAIL)</label>
                <input className="qc-input" style={{ width: '100%', marginTop: 4 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. 2 bottles cap seal ruptured — replace & re-seal carton" />
              </div>
            </div>

            {detail.status === 'PICKED' && !detail.segregationBlocked && (
              <div className="qc-inline-actions" style={{ marginTop: 14 }}>
                <button
                  type="button"
                  className="qc-btn danger"
                  disabled={busy || !cannotPassOrder}
                  style={!cannotPassOrder ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}
                  onClick={() => void submit('FAILED')}
                >
                  {busy && cannotPassOrder ? 'Recording Failure & Quarantine...' : 'Fail → Return to Stock Manager & Quarantine Defective Units'}
                </button>
                <button
                  type="button"
                  className="qc-btn success"
                  disabled={busy || cannotPassOrder}
                  style={cannotPassOrder ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}
                  onClick={() => void submit('PASSED')}
                >
                  {busy && !cannotPassOrder ? 'Recording...' : 'Pass Order & Issue QC Sticker →'}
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
      <PageHeader
        title="Failed Inspections & Reinspection"
        description="Orders failed by QC go back to Stock Manager Order Preparation for rework. Once Stock Manager re-packs & confirms, they become Ready for Reinspection here."
        crumbs={['Dashboard', 'Reinspections']}
      />
      <section className="qc-card">
        <div className="qc-table-wrap">
          <table className="qc-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Last Failure Note</th>
                <th>Rework Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading && !board ? (
                <tr><td colSpan={5}>Loading...</td></tr>
              ) : !rows.length ? (
                <tr><td colSpan={5}>No failed orders awaiting reinspection.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.orderId}>
                    <td><Link className="qc-order-link" href={`/qc/inspections/${r.orderId}`}>{r.orderNumber}</Link></td>
                    <td>{r.customer} ({r.branch})</td>
                    <td>{r.latestInspection?.note ?? 'Failed previous QC check'}</td>
                    <td>
                      {r.awaitingStockRework ? (
                        <Badge tone="amber">Awaiting Stock Manager Re-pack</Badge>
                      ) : (
                        <Badge tone="green">Re-packed · Ready for QC Reinspection</Badge>
                      )}
                    </td>
                    <td>
                      <Link className="qc-btn primary" href={`/qc/inspections/${r.orderId}`}>
                        {r.awaitingStockRework ? 'View / Override →' : 'Reinspect Now →'}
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

export function QcHandover() {
  const { board, loading } = useQcBoard();
  const rows = board?.handover ?? [];
  return (
    <div className="qc-page">
      <PageHeader
        title="Passed Orders & Handover"
        description="Orders certified QC_PASSED with holographic seal sticker — ready for Deliverer dispatch pickup."
        crumbs={['Dashboard', 'Passed & Handover']}
      />
      <section className="qc-card">
        <div className="qc-table-wrap">
          <table className="qc-table">
            <thead>
              <tr><th>Order</th><th>Customer</th><th>Cartons / Seal</th><th>QC Sticker</th><th>Status</th></tr>
            </thead>
            <tbody>
              {loading && !board ? <tr><td colSpan={5}>Loading...</td></tr> : !rows.length ? <tr><td colSpan={5}>No QC_PASSED orders awaiting handover yet.</td></tr> : rows.map((r) => (
                <tr key={r.orderId}>
                  <td><strong>{r.orderNumber}</strong></td>
                  <td>{r.customer} ({r.branch})</td>
                  <td>{r.cartons} ctn · {r.sealId ?? 'Sealed'}</td>
                  <td><Badge tone="green">✓ {r.latestInspection?.stickerRef ?? 'CERTIFIED'}</Badge></td>
                  <td><Badge tone="blue">{r.status} (Deliverer Queue)</Badge></td>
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
 * 6A. Customer Return Inspections (`/qc/returns`)
 * ========================================================================== */

export function QcReturnQueue() {
  const [board, setBoard] = useState<ReturnBoardDto | null>(null);
  const [filter, setFilter] = useState<'AWAITING' | 'VERIFIED'>('AWAITING');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReturns = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setBoard(await returnsApi.board({ status: 'ALL' }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReturns();
  }, [loadReturns]);

  const awaitingRows = (board?.rows ?? []).filter((r) => r.status === 'RECEIVED');
  const verifiedRows = (board?.rows ?? []).filter((r) => r.status === 'QC_VERIFIED' || r.status === 'CLASSIFIED' || r.status === 'CLOSED');
  const visibleRows = filter === 'AWAITING' ? awaitingRows : verifiedRows;

  return (
    <div className="qc-page">
      <PageHeader
        title="Customer Return Inspections"
        description="Verify physical condition of returned salon parcels received at dock before Stock Manager classification."
        crumbs={['Dashboard', 'Return Inspections']}
        actions={
          <>
            <Link href="/qc/quarantine" className="qc-btn">
              Open Quarantine Lots →
            </Link>
            <button type="button" className="qc-btn" onClick={() => void loadReturns()}>
              ↻ Refresh
            </button>
          </>
        }
      />

      {error && <div className="qc-note" style={{ color: '#dc2626', fontWeight: 700, marginBottom: 12 }}>{error}</div>}

      <div className="qc-filter-chips" style={{ marginBottom: 14 }}>
        <button
          type="button"
          className={`qc-filter-chip${filter === 'AWAITING' ? ' active' : ''}`}
          onClick={() => setFilter('AWAITING')}
        >
          Awaiting QC Verification ({awaitingRows.length})
        </button>
        <button
          type="button"
          className={`qc-filter-chip${filter === 'VERIFIED' ? ' active' : ''}`}
          onClick={() => setFilter('VERIFIED')}
        >
          Verified History ({verifiedRows.length})
        </button>
      </div>

      <section className="qc-card">
        <div className="qc-section-head">
          <div>
            <h2 className="qc-section-title">
              {filter === 'AWAITING' ? 'Returns Awaiting QC Verification' : 'Verified Return Cases'}{' '}
              <Badge tone={filter === 'AWAITING' ? 'amber' : 'green'}>{visibleRows.length}</Badge>
            </h2>
            <p className="qc-section-subtitle">
              Once QC verifies physical condition, the case moves to Stock Manager → Quarantine &amp; Returns for Restock / Quarantine / Damaged classification.
            </p>
          </div>
        </div>
        <div className="qc-table-wrap">
          <table className="qc-table">
            <thead>
              <tr><th>RMA</th><th>Order</th><th>Customer</th><th>Units</th><th>Status</th><th>Action</th></tr>
            </thead>
            <tbody>
              {loading && !board ? (
                <tr><td colSpan={6}>Loading returns...</td></tr>
              ) : !visibleRows.length ? (
                <tr><td colSpan={6}>No return cases in this view.</td></tr>
              ) : (
                visibleRows.map((r) => (
                  <tr key={r.id}>
                    <td><Link className="qc-order-link" href={`/qc/returns/${r.id}`}>{r.reference}</Link></td>
                    <td>{r.orderNumber}</td>
                    <td>{r.customer ?? 'Salon'}</td>
                    <td>{r.units}</td>
                    <td><Badge tone={r.status === 'RECEIVED' ? 'amber' : 'green'}>{r.status}</Badge></td>
                    <td>
                      <Link className="qc-btn primary" href={`/qc/returns/${r.id}`}>
                        {r.status === 'RECEIVED' ? 'Verify Return →' : 'View Verified'}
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
 * 6B. Warehouse Quarantine Lots (`/qc/quarantine`)
 * ========================================================================== */

export function QcQuarantineQueue() {
  const [qBoard, setQBoard] = useState<QcQuarantineBoardDto | null>(null);
  const [selectedLot, setSelectedLot] = useState<QcQuarantineLotDto | null>(null);
  const [releaseQty, setReleaseQty] = useState(0);
  const [damageQty, setDamageQty] = useState(0);
  const [qNote, setQNote] = useState('');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadQuarantine = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const quarRes = await qcApi.quarantine();
      setQBoard(quarRes);
      if (quarRes.lots.length > 0) {
        const first = quarRes.lots[0];
        setSelectedLot(first);
        setReleaseQty(first.quarantinedQty);
        setDamageQty(0);
      } else {
        setSelectedLot(null);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQuarantine();
  }, [loadQuarantine]);

  const pickLot = (lot: QcQuarantineLotDto) => {
    setSelectedLot(lot);
    setReleaseQty(lot.quarantinedQty);
    setDamageQty(0);
    setQNote('');
    setError(null);
    setTimeout(() => {
      const el = document.getElementById('qc-quarantine-release-input');
      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      el?.focus();
    }, 40);
  };

  const handleResolveQuarantine = async () => {
    if (!selectedLot) return;
    if (releaseQty + damageQty <= 0 || releaseQty + damageQty > selectedLot.quarantinedQty) {
      setError(`Release + Damaged (${releaseQty + damageQty}) must be between 1 and ${selectedLot.quarantinedQty} quarantined units.`);
      return;
    }
    if (qNote.trim().length < 3) {
      setError('Please enter a QC inspection note (at least 3 characters).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await qcApi.resolveQuarantine(selectedLot.variantId, {
        releaseQty,
        damageQty,
        note: qNote.trim(),
      });
      notifyQcBoardUpdated();
      setToast(
        `✓ ${selectedLot.sku}: ${releaseQty} units released to Sellable Stock, ${damageQty} units marked Damaged! Stock Manager inventory updated live.`,
      );
      setQNote('');
      await loadQuarantine();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="qc-page">
      <PageHeader
        title="Warehouse Quarantine Lots"
        description="Inspect quarantined SKUs (from failed QC order checks, customer returns, or Stock Manager holds) and release good units back to sellable stock or reject defective units as Damaged."
        crumbs={['Dashboard', 'Quarantine Lots']}
        actions={
          <button type="button" className="qc-btn" onClick={() => void loadQuarantine()}>
            ↻ Refresh
          </button>
        }
      />

      {error && <div className="qc-note" style={{ color: '#dc2626', fontWeight: 700, marginBottom: 12 }}>{error}</div>}

      <div className="qc-grid-2">
        <div className="qc-stack">
          <section className="qc-card">
            <div className="qc-section-head">
              <div>
                <h2 className="qc-section-title">
                  Quarantined SKUs Awaiting QC <Badge tone="amber">{qBoard?.lots.length ?? 0} Lots · {qBoard?.totalUnits ?? 0} Units</Badge>
                </h2>
                <p className="qc-section-subtitle">
                  Synchronized with Stock Manager warehouse quarantine inventory.
                </p>
              </div>
            </div>
            <div className="qc-table-wrap">
              <table className="qc-table">
                <thead>
                  <tr>
                    <th>SKU &amp; Product</th>
                    <th>Bay / Location</th>
                    <th>Quarantined</th>
                    <th>Hold / Failure Reason</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && !qBoard ? (
                    <tr><td colSpan={5}>Loading quarantine lots...</td></tr>
                  ) : !qBoard?.lots.length ? (
                    <tr><td colSpan={5}>All warehouse quarantine lots have been cleared! (0 units in quarantine)</td></tr>
                  ) : (
                    qBoard.lots.map((lot) => (
                      <tr
                        key={lot.variantId}
                        className={selectedLot?.variantId === lot.variantId ? 'qc-selected-row' : ''}
                        onClick={() => pickLot(lot)}
                        style={{ cursor: 'pointer' }}
                      >
                        <td>
                          <span className="qc-cell-strong">{lot.productName}</span>
                          <span className="qc-cell-note">{lot.sku} · {lot.variantName}</span>
                        </td>
                        <td>{lot.location}</td>
                        <td><Badge tone="amber">{lot.quarantinedQty} units</Badge></td>
                        <td>{lot.holdReason}</td>
                        <td>
                          <button
                            type="button"
                            className={selectedLot?.variantId === lot.variantId ? 'qc-btn success' : 'qc-btn primary'}
                            onClick={(e) => {
                              e.stopPropagation();
                              pickLot(lot);
                            }}
                          >
                            {selectedLot?.variantId === lot.variantId ? 'Inspecting ✓' : 'Inspect Lot →'}
                          </button>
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
                <h2 className="qc-section-title">Recent Quarantine Ledger Events</h2>
                <p className="qc-section-subtitle">Shared immutable stock movement history visible to both QC and Stock Manager.</p>
              </div>
            </div>
            <div className="qc-table-wrap">
              <table className="qc-table">
                <thead>
                  <tr><th>Time</th><th>SKU</th><th>Event</th><th>Δ Quarantine</th><th>Actor &amp; Note</th></tr>
                </thead>
                <tbody>
                  {(qBoard?.history ?? []).map((h) => (
                    <tr key={h.id}>
                      <td>{new Date(h.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                      <td><strong>{h.sku}</strong></td>
                      <td><Badge tone={h.kind === 'RELEASED_FROM_QUARANTINE' ? 'green' : h.kind === 'MARKED_DAMAGED' ? 'red' : 'amber'}>{h.kind.replaceAll('_', ' ')}</Badge></td>
                      <td>{h.quarantinedDelta > 0 ? `+${h.quarantinedDelta}` : h.quarantinedDelta}</td>
                      <td><strong>{h.actor}:</strong> {h.reason ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <aside className="qc-card qc-card-pad">
          {!selectedLot ? (
            <div className="qc-empty">Select a quarantined SKU on the left to inspect and clear or reject units.</div>
          ) : (
            <>
              <span className="qc-eyebrow">QC QUARANTINE CLEARANCE</span>
              <h2 className="qc-section-title" style={{ marginTop: 4 }}>{selectedLot.productName}</h2>
              <p className="qc-section-subtitle">
                <strong>{selectedLot.sku}</strong> · {selectedLot.location}
              </p>

              <div className="qc-note" style={{ marginTop: 10 }}>
                <strong>Held Reason ({selectedLot.heldBy}):</strong> {selectedLot.holdReason}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 12, textAlign: 'center' }}>
                <div className="qc-subcard">
                  <small className="qc-eyebrow">Physical</small>
                  <div style={{ fontSize: 18, fontWeight: 800 }}>{selectedLot.physicalQty}</div>
                </div>
                <div className="qc-subcard amber">
                  <small className="qc-eyebrow">In Quarantine</small>
                  <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--qc-amber)' }}>{selectedLot.quarantinedQty}</div>
                </div>
                <div className="qc-subcard green">
                  <small className="qc-eyebrow">Sellable Now</small>
                  <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--qc-green)' }}>{selectedLot.availableQty}</div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10 }}>
                <div>
                  <label className="qc-eyebrow">1. APPROVE &amp; RELEASE (SELLABLE)</label>
                  <input
                    id="qc-quarantine-release-input"
                    type="number"
                    min={0}
                    max={selectedLot.quarantinedQty}
                    className="qc-input"
                    style={{ width: '100%', marginTop: 4 }}
                    value={releaseQty}
                    onChange={(e) => {
                      const r = Math.max(0, Math.min(selectedLot.quarantinedQty, Number(e.target.value) || 0));
                      setReleaseQty(r);
                      if (r + damageQty > selectedLot.quarantinedQty) {
                        setDamageQty(selectedLot.quarantinedQty - r);
                      }
                    }}
                  />
                </div>

                <div>
                  <label className="qc-eyebrow">2. REJECT AS DAMAGED</label>
                  <input
                    type="number"
                    min={0}
                    max={selectedLot.quarantinedQty}
                    className="qc-input"
                    style={{ width: '100%', marginTop: 4 }}
                    value={damageQty}
                    onChange={(e) => {
                      const d = Math.max(0, Math.min(selectedLot.quarantinedQty, Number(e.target.value) || 0));
                      setDamageQty(d);
                      if (releaseQty + d > selectedLot.quarantinedQty) {
                        setReleaseQty(selectedLot.quarantinedQty - d);
                      }
                    }}
                  />
                </div>
              </div>

              <div style={{ fontSize: 12, fontWeight: 700, marginTop: 6, color: '#334155' }}>
                Resolving {releaseQty + damageQty} of {selectedLot.quarantinedQty} units ({selectedLot.quarantinedQty - (releaseQty + damageQty)} stay in quarantine)
              </div>

              <div style={{ marginTop: 8 }}>
                <label className="qc-eyebrow">QC INSPECTION FINDINGS *</label>
                <textarea
                  className="qc-textarea"
                  rows={2}
                  style={{ minHeight: 58 }}
                  value={qNote}
                  onChange={(e) => setQNote(e.target.value)}
                  placeholder="e.g. 5 bottles seal passed; 2 bottles cap cracked."
                />
              </div>

              <button
                type="button"
                className="qc-btn primary qc-full-btn"
                disabled={busy}
                onClick={() => void handleResolveQuarantine()}
                style={{ marginTop: 10 }}
              >
                {busy ? 'Updating Stock Ledger...' : 'Confirm QC Quarantine Decision →'}
              </button>
            </>
          )}
        </aside>
      </div>

      <Toast text={toast} onClose={() => setToast('')} />
    </div>
  );
}

export function QcReturnCase({ returnId }: { returnId: string }) {
  const [rc, setRc] = useState<ReturnCaseDto | null>(null);
  const [splits, setSplits] = useState<Record<string, { good: number; damaged: number; review: number }>>({});
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const submittingRef = useRef(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void returnsApi
      .getOne(returnId)
      .then((res) => {
        setRc(res);
        const init: Record<string, { good: number; damaged: number; review: number }> = {};
        for (const l of res.lines) {
          const max = l.verifiedQty ?? l.requestedQty;
          const d = l.qcDamagedQty ?? 0;
          const r = l.qcReviewQty ?? 0;
          const g = l.qcGoodQty ?? Math.max(0, max - d - r);
          init[l.orderItemId] = { good: g, damaged: d, review: r };
        }
        setSplits(init);
        setNote(res.qcNote ?? '');
      })
      .catch((e) => setError((e as Error).message));
  }, [returnId]);

  const updateLineSplit = (
    orderItemId: string,
    max: number,
    changed: 'good' | 'damaged' | 'review',
    rawVal: number,
  ) => {
    const val = Math.max(0, Math.min(max, Math.floor(rawVal) || 0));
    setSplits((prev) => {
      const cur = prev[orderItemId] ?? { good: max, damaged: 0, review: 0 };
      if (changed === 'damaged') {
        const nextReview = Math.min(cur.review, max - val);
        const nextGood = max - val - nextReview;
        return { ...prev, [orderItemId]: { good: nextGood, damaged: val, review: nextReview } };
      }
      if (changed === 'review') {
        const nextDamaged = Math.min(cur.damaged, max - val);
        const nextGood = max - nextDamaged - val;
        return { ...prev, [orderItemId]: { good: nextGood, damaged: nextDamaged, review: val } };
      }
      // changed === 'good'
      const remaining = max - val;
      const nextDamaged = Math.min(cur.damaged, remaining);
      const nextReview = remaining - nextDamaged;
      return { ...prev, [orderItemId]: { good: val, damaged: nextDamaged, review: nextReview } };
    });
  };

  const submitVerify = async () => {
    if (!rc || !rc.lines.length || submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const updated = await returnsApi.qcVerify(rc.id, {
        lines: rc.lines.map((l) => {
          const sp = splits[l.orderItemId] ?? { good: l.requestedQty, damaged: 0, review: 0 };
          return {
            orderItemId: l.orderItemId,
            verifiedQty: sp.good + sp.damaged + sp.review,
            qcGoodQty: sp.good,
            qcDamagedQty: sp.damaged,
            qcReviewQty: sp.review,
            note: note.trim() || undefined,
          };
        }),
        note: note.trim() || undefined,
      });
      setRc(updated);
      notifyQcBoardUpdated();
      setToast(`✓ ${updated.reference} verified! Now queued in Stock Manager → Quarantine & Returns for final stock classification.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="qc-page">
      <PageHeader
        title={rc ? `Return Verification · ${rc.reference}` : 'Return Verification'}
        crumbs={['Dashboard', 'Return Inspections', rc?.reference ?? returnId]}
        actions={<Link href="/qc/returns" className="qc-btn">← Back to Return Inspections</Link>}
      />
      {error && <div className="qc-note" style={{ color: '#dc2626', marginBottom: 12 }}>{error}</div>}
      {rc && (
        <section className="qc-card qc-card-pad">
          {rc.lines.map((line) => {
            const max = line.verifiedQty ?? line.requestedQty;
            const sp = splits[line.orderItemId] ?? { good: max, damaged: 0, review: 0 };
            const isEditable = rc.status === 'RECEIVED';
            return (
              <div key={line.orderItemId} style={{ paddingBottom: 12, marginBottom: 12, borderBottom: '1px solid #edf0f6' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <h2 className="qc-section-title">{line.productName} ({line.sku})</h2>
                    <p className="qc-section-subtitle">
                      Order {rc.orderNumber} · Status: <strong>{rc.status}</strong> · Returned parcel quantity: <strong>{max} units</strong>
                    </p>
                  </div>
                  <Badge tone="green">
                    Split Total: {sp.good + sp.damaged + sp.review} / {max} units
                  </Badge>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginTop: 12 }}>
                  <div>
                    <label className="qc-eyebrow">Good (Recommend Restock)</label>
                    <input
                      type="number"
                      min={0}
                      max={max}
                      disabled={!isEditable}
                      className="qc-input"
                      style={{ width: '100%', marginTop: 4 }}
                      value={sp.good}
                      onChange={(e) => updateLineSplit(line.orderItemId, max, 'good', Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <label className="qc-eyebrow">Damaged (Recommend Scrap)</label>
                    <input
                      type="number"
                      min={0}
                      max={max}
                      disabled={!isEditable}
                      className="qc-input"
                      style={{ width: '100%', marginTop: 4 }}
                      value={sp.damaged}
                      onChange={(e) => updateLineSplit(line.orderItemId, max, 'damaged', Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <label className="qc-eyebrow">Needs Review (Recommend Quarantine)</label>
                    <input
                      type="number"
                      min={0}
                      max={max}
                      disabled={!isEditable}
                      className="qc-input"
                      style={{ width: '100%', marginTop: 4 }}
                      value={sp.review}
                      onChange={(e) => updateLineSplit(line.orderItemId, max, 'review', Number(e.target.value))}
                    />
                  </div>
                </div>
              </div>
            );
          })}
          <div>
            <label className="qc-eyebrow">QC Inspection Findings</label>
            <textarea
              className="qc-textarea"
              style={{ marginTop: 4 }}
              disabled={rc.status !== 'RECEIVED'}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. 4 bottles factory-sealed and intact; 2 bottles nozzle broken during transit."
            />
          </div>
          {rc.status === 'RECEIVED' ? (
            <button type="button" className="qc-btn primary" disabled={busy} onClick={() => void submitVerify()} style={{ marginTop: 12 }}>
              {busy ? 'Submitting...' : 'Submit QC Verification to Stock Manager →'}
            </button>
          ) : (
            <div className="qc-note" style={{ marginTop: 12 }}>Already verified ({rc.status}) — queued in Stock Manager → Quarantine &amp; Returns for final stock classification.</div>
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
      <PageHeader title="QC Reports & Performance" description="Live inspection metrics and first-pass quality indicators." crumbs={['Compliance & Audits', 'QC Reports']} />
      <div className="qc-stat-grid">
        <Stat label="Passed today" value={st ? String(st.passedToday) : '—'} note="Certified orders" icon="✓" tone="green" />
        <Stat label="Failed today" value={st ? String(st.failedToday) : '—'} note="Returned for rework" icon="↻" tone="red" />
        <Stat label="First-pass rate" value={st ? `${st.passRatePercent}%` : '—'} note="Live ratio" icon="◎" tone="blue" />
        <Stat label="Quarantine & returns" value={st ? `${st.quarantineLotsCount} / ${st.returnsAwaitingQc}` : '—'} note="Quarantine lots / Return cases" icon="↩" tone="amber" />
      </div>
    </div>
  );
}

export function QcActivity() {
  const { board, loading } = useQcBoard();
  const rows = board?.history ?? [];
  return (
    <div className="qc-page">
      <PageHeader title="QC Activity & Audit History" description="Chronological audit history of all completed QC inspections." crumbs={['Compliance & Audits', 'Activity History']} />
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
  const [tab, setTab] = useState<'ACTIVE' | 'HISTORY'>('ACTIVE');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void qcApi
      .myGoals()
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const active = (data?.items ?? []).filter((g) => g.status === 'ACTIVE' || g.status === 'OVERDUE');
  const closed = (data?.items ?? []).filter(
    (g) => g.status === 'COMPLETED' || g.status === 'NOT_COMPLETED' || g.status === 'WITHDRAWN',
  );

  return (
    <div className="qc-page">
      <PageHeader
        title="My Assigned Goals & History"
        description="Owner-assigned quality targets and completed goal history."
        crumbs={['Goals & Performance', 'My Assigned Goals']}
        actions={
          <div className="qc-filter-chips">
            <button
              type="button"
              className={`qc-filter-chip${tab === 'ACTIVE' ? ' active' : ''}`}
              onClick={() => setTab('ACTIVE')}
            >
              Active Goals ({active.length})
            </button>
            <button
              type="button"
              className={`qc-filter-chip${tab === 'HISTORY' ? ' active' : ''}`}
              onClick={() => setTab('HISTORY')}
            >
              Goal History ({closed.length})
            </button>
          </div>
        }
      />

      <div className="qc-stat-grid qc-stat-grid-3">
        <Stat label="Active targets" value={data ? String(data.summary.active) : '—'} note="Assigned by Owner" icon="◎" tone="blue" />
        <Stat label="Completed" value={data ? String(data.summary.completed) : '—'} note="Targets achieved" icon="✓" tone="green" />
        <Stat label="Completion rate" value={data ? `${data.summary.completionPercent}%` : '—'} note="Historical score" icon="▥" tone="blue" />
      </div>

      {loading && !data ? (
        <section className="qc-card qc-card-pad">Loading goals...</section>
      ) : tab === 'ACTIVE' ? (
        <section className="qc-card qc-card-pad">
          {!active.length ? (
            <div className="qc-empty">No active QC goals assigned right now.</div>
          ) : (
            active.map((g, idx) => (
              <div
                key={g.id}
                style={{
                  padding: idx === 0 ? '4px 0 12px' : '12px 0',
                  borderBottom: idx === active.length - 1 ? 'none' : '1px solid #edf0f6',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div>
                    <strong style={{ fontSize: 13.5 }}>{g.name}</strong>
                    <span className="qc-cell-note">
                      {g.reference} · Assigned by {g.assignedBy} · Due {new Date(g.deadline).toLocaleDateString()}
                    </span>
                  </div>
                  <Badge tone={g.status === 'OVERDUE' ? 'red' : 'green'}>{g.status}</Badge>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, marginTop: 8, marginBottom: 4 }}>
                  <span>{g.current} / {g.target} completed</span>
                  <span style={{ color: 'var(--qc-blue)' }}>{g.progressPercent}%</span>
                </div>
                <div className="qc-progress">
                  <span style={{ width: `${g.progressPercent}%` }} />
                </div>
              </div>
            ))
          )}
        </section>
      ) : (
        <section className="qc-card">
          <div className="qc-table-wrap">
            <table className="qc-table">
              <thead>
                <tr>
                  <th>Goal</th>
                  <th>Final Score</th>
                  <th>Status</th>
                  <th>Owner Feedback</th>
                </tr>
              </thead>
              <tbody>
                {!closed.length ? (
                  <tr><td colSpan={4}>No past completed QC goals yet.</td></tr>
                ) : (
                  closed.map((g) => (
                    <tr key={g.id}>
                      <td>
                        <span className="qc-cell-strong">{g.name}</span>
                        <span className="qc-cell-note">{g.reference}</span>
                      </td>
                      <td><strong>{g.current} / {g.target} ({g.progressPercent}%)</strong></td>
                      <td>
                        <Badge tone={g.status === 'COMPLETED' ? 'green' : 'red'}>
                          {g.status.replaceAll('_', ' ')}
                        </Badge>
                      </td>
                      <td>{g.feedback ?? '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

export function QcGoalHistory() {
  return <QcGoals />;
}
