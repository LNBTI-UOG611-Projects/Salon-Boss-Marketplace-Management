'use client';

import { isValidDistrict, normalizeSriLankanPhone, type SalonDto } from '@bossone/shared';
import { useState } from 'react';
import { LocationFields, type LocationValue } from './verification';
import { Alert, Button, Card, Checkbox, Field, Input } from './ui';

export interface SalonFormValue extends LocationValue {
  tradeName: string;
  branchTag: string;
  phone: string;
  invoiceEmail: string;
  businessRegNo: string;
  liftGateRequired: boolean;
  groundFloorBay: boolean;
  forkliftAccess: boolean;
}

export function salonToForm(s?: SalonDto): SalonFormValue {
  return {
    tradeName: s?.tradeName ?? '',
    branchTag: s?.branchTag ?? '',
    phone: s?.phone ?? '',
    invoiceEmail: s?.invoiceEmail ?? '',
    businessRegNo: s?.businessRegNo ?? '',
    street: s?.street ?? '',
    city: s?.city ?? '',
    district: s?.district ?? '',
    province: s?.province ?? '',
    postalCode: s?.postalCode ?? '',
    latitude: s?.latitude ?? undefined,
    longitude: s?.longitude ?? undefined,
    liftGateRequired: s?.liftGateRequired ?? false,
    groundFloorBay: s?.groundFloorBay ?? false,
    forkliftAccess: s?.forkliftAccess ?? false,
  };
}

/** Converts the form to an API body: empty strings are left out. With `lockedDetails`, only contact fields are sent. */
export function formToBody(v: SalonFormValue, lockedDetails: boolean): Record<string, unknown> {
  const contact = {
    branchTag: v.branchTag || undefined,
    phone: v.phone,
    invoiceEmail: v.invoiceEmail || undefined,
    liftGateRequired: v.liftGateRequired,
    groundFloorBay: v.groundFloorBay,
    forkliftAccess: v.forkliftAccess,
  };
  if (lockedDetails) return contact;
  return {
    ...contact,
    tradeName: v.tradeName,
    businessRegNo: v.businessRegNo || undefined,
    street: v.street,
    city: v.city,
    district: v.district,
    province: v.province,
    postalCode: v.postalCode || undefined,
    latitude: v.latitude,
    longitude: v.longitude,
  };
}

function validate(v: SalonFormValue, lockedDetails: boolean): string | null {
  if (!normalizeSriLankanPhone(v.phone)) return 'Enter a valid salon phone number';
  if (lockedDetails) return null;
  if (v.tradeName.trim().length < 2) return 'Enter the salon trade name';
  if (!v.street.trim() || !v.city.trim()) return 'Enter the street address and city';
  if (!isValidDistrict(v.province, v.district)) return 'Choose a province and district';
  if (v.postalCode && !/^[0-9]{5}$/.test(v.postalCode)) return 'Postal code is 5 digits';
  return null;
}

/** A6 - salon details form, used for new salons and for editing. */
export function SalonForm({
  initial,
  lockedDetails,
  submitLabel,
  onSave,
}: {
  initial: SalonFormValue;
  lockedDetails: boolean;
  submitLabel: string;
  onSave: (body: Record<string, unknown>) => Promise<unknown>;
}) {
  const [v, setV] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof SalonFormValue) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setV({ ...v, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = validate(v, lockedDetails);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await onSave(formToBody(v, lockedDetails));
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-space-lg">
      <Card title="Salon details" subtitle={lockedDetails ? 'Name and location are locked after submission. Contact support to change them.' : 'As shown on your business registration.'}>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Salon trade name" required>
            {(id) => <Input id={id} disabled={lockedDetails} value={v.tradeName} onChange={set('tradeName')} placeholder="Aura Luxury Salon & Spa" />}
          </Field>
          <Field label="Branch name or tag" hint="e.g. Flagship, Kandy">
            {(id) => <Input id={id} value={v.branchTag} onChange={set('branchTag')} />}
          </Field>
          <Field label="Salon phone" required>
            {(id) => <Input id={id} type="tel" value={v.phone} onChange={set('phone')} placeholder="011 234 5678" />}
          </Field>
          <Field label="Invoice email" hint="Where invoices are sent">
            {(id) => <Input id={id} type="email" value={v.invoiceEmail} onChange={set('invoiceEmail')} />}
          </Field>
          <Field label="Business registration no." hint="Optional">
            {(id) => <Input id={id} disabled={lockedDetails} value={v.businessRegNo} onChange={set('businessRegNo')} placeholder="PV00012345" />}
          </Field>
        </div>
      </Card>

      <Card title="Premises location">
        <LocationFields value={v} onChange={(loc) => setV({ ...v, ...loc })} disabled={lockedDetails} streetLabel="Street & building address" />
      </Card>

      <Card title="Delivery & unloading" subtitle="Helps us send the right vehicle for heavy equipment.">
        <div className="grid gap-3 md:grid-cols-3">
          <Checkbox label="Ground-floor unloading" checked={v.groundFloorBay} onChange={set('groundFloorBay')} />
          <Checkbox label="Lift-gate truck needed" checked={v.liftGateRequired} onChange={set('liftGateRequired')} />
          <Checkbox label="Forklift available" checked={v.forkliftAccess} onChange={set('forkliftAccess')} />
        </div>
      </Card>

      {error && <Alert tone="error">{error}</Alert>}
      {saved && <Alert tone="success">Saved.</Alert>}
      <div className="flex justify-end">
        <Button type="submit" variant="primary" icon="save" loading={busy}>{submitLabel}</Button>
      </div>
    </form>
  );
}
