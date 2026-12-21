'use client';

import {
  coordinatePairProblem,
  isValidDistrict,
  normalizeSriLankanPhone,
  type AddressDto,
  type LocationSource,
  type SalonDto,
} from '@bossone/shared';
import { useState } from 'react';
import { Alert, Button, Card, EmptyState, Field, Icon, Input, Modal, PageHeader, Select, Spinner, Textarea } from '@/components/ui';
import { LocationFields } from '@/components/verification';
import { apiFetch } from '@/lib/api';
import { useAction, useApi } from '@/lib/use-api';

interface FormValue {
  label: string;
  salonId: string;
  recipientName: string;
  phone: string;
  street: string;
  line2: string;
  city: string;
  district: string;
  province: string;
  postalCode: string;
  latitude?: number;
  longitude?: number;
  locationSource?: LocationSource;
  googlePlaceId?: string;
  formattedAddress?: string;
  driverNotes: string;
  isDefault: boolean;
}

const EMPTY: FormValue = { label: '', salonId: '', recipientName: '', phone: '', street: '', line2: '', city: '', district: '', province: '', postalCode: '', driverNotes: '', isDefault: false };

function toForm(a: AddressDto): FormValue {
  return {
    label: a.label, salonId: a.salonId ?? '', recipientName: a.recipientName, phone: a.phone, street: a.line1, line2: a.line2 ?? '',
    city: a.city, district: a.district, province: a.province, postalCode: a.postalCode ?? '',
    latitude: a.latitude ?? undefined, longitude: a.longitude ?? undefined,
    locationSource: a.locationSource ?? undefined, googlePlaceId: a.googlePlaceId ?? undefined,
    formattedAddress: a.formattedAddress ?? undefined,
    driverNotes: a.driverNotes ?? '', isDefault: a.isDefault,
  };
}

/** A8 - Delivery address management (Stitch: boss_delivery_address_management_*). */
export default function AddressesPage() {
  const addresses = useApi<AddressDto[]>('/addresses');
  const salons = useApi<SalonDto[]>('/salons');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormValue>(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<AddressDto | null>(null);
  const save = useAction();
  const action = useAction();

  if (addresses.error) return <Alert tone="error">{addresses.error}</Alert>;
  if (!addresses.data) return <Spinner />;
  const list = addresses.data;
  const salonOptions = (salons.data ?? []).filter((s) => !s.archived).map((s) => ({ value: s.id, label: s.tradeName }));
  const set = (k: keyof FormValue) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  function startNew() {
    setEditingId(null);
    setForm(EMPTY);
    setFormError(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (form.label.trim().length < 2 || form.recipientName.trim().length < 2) return setFormError('Enter a label and recipient name');
    if (!normalizeSriLankanPhone(form.phone)) return setFormError('Enter a valid phone number for the recipient');
    if (!form.street.trim() || !form.city.trim() || !isValidDistrict(form.province, form.district)) return setFormError('Complete the address, province and district');
    if (form.postalCode && !/^[0-9]{5}$/.test(form.postalCode)) return setFormError('Postal code is 5 digits');
    // The pin is optional; what is never allowed is half a pin or one out of range.
    const pinProblem = coordinatePairProblem(form.latitude, form.longitude);
    if (pinProblem) return setFormError(pinProblem);
    setFormError(null);
    const body = {
      label: form.label.trim(), salonId: form.salonId || undefined, recipientName: form.recipientName.trim(), phone: form.phone,
      line1: form.street.trim(), line2: form.line2.trim() || undefined, city: form.city.trim(), district: form.district, province: form.province,
      postalCode: form.postalCode || undefined, latitude: form.latitude, longitude: form.longitude,
      locationSource: form.latitude !== undefined ? (form.locationSource ?? 'MANUAL') : undefined,
      googlePlaceId: form.googlePlaceId || undefined,
      formattedAddress: form.formattedAddress?.trim() || undefined,
      driverNotes: form.driverNotes.trim() || undefined, isDefault: form.isDefault,
    };
    const res = await save.run(() =>
      apiFetch<AddressDto>(editingId ? `/addresses/${editingId}` : '/addresses', { method: editingId ? 'PUT' : 'POST', body: JSON.stringify(body) }),
    );
    if (res) {
      await addresses.reload();
      startNew();
    }
  }

  async function makeDefault(id: string) {
    const res = await action.run(() => apiFetch<AddressDto[]>(`/addresses/${id}/default`, { method: 'POST' }));
    if (res) addresses.setData(res);
  }

  async function remove() {
    if (!toDelete) return;
    const res = await action.run(() => apiFetch<AddressDto[]>(`/addresses/${toDelete.id}`, { method: 'DELETE' }));
    if (res) addresses.setData(res);
    if (editingId === toDelete.id) startNew();
    setToDelete(null);
  }

  return (
    <div className="space-y-space-lg">
      <PageHeader eyebrow="Account" title="Delivery addresses" description="Choose one of these at checkout. Changing or deleting an address never changes orders already placed." />
      {action.error && <Alert tone="error">{action.error}</Alert>}

      <div className="grid gap-space-lg xl:grid-cols-[1fr_1fr]">
        <div className="space-y-space-md">
          {list.length === 0 ? (
            <EmptyState icon="location_off" title="No addresses yet">Add the address where your salon receives deliveries.</EmptyState>
          ) : list.map((a) => (
            <article key={a.id} className={`rounded-xl border bg-surface-container-lowest p-4 ${a.isDefault ? 'border-secondary-container' : 'border-outline-variant/40'}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-title-md text-primary">{a.label}</h3>
                  {a.salonName && <p className="text-body-sm text-on-surface-variant">For {a.salonName}</p>}
                </div>
                {a.isDefault && <span className="rounded bg-secondary-fixed px-2 py-0.5 text-label-sm uppercase text-on-secondary-fixed-variant">Default</span>}
              </div>
              <p className="mt-2 text-body-md">{a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city}</p>
              <p className="text-body-md text-on-surface-variant">{a.district}, {a.province} {a.postalCode}</p>
              <p className="mt-1 flex items-center gap-1 text-body-md"><Icon name="person" className="!text-[16px]" /> {a.recipientName} · {a.phone}</p>
              {a.driverNotes && <p className="mt-2 rounded-lg bg-surface-container-low p-2 text-body-sm"><Icon name="local_shipping" className="!text-[14px]" /> {a.driverNotes}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="secondary" icon="edit" onClick={() => { setEditingId(a.id); setForm(toForm(a)); setFormError(null); }}>Edit</Button>
                {!a.isDefault && <Button variant="ghost" icon="star" onClick={() => makeDefault(a.id)} disabled={action.busy}>Set as default</Button>}
                <Button variant="ghost" icon="delete" className="text-error" onClick={() => setToDelete(a)}>Delete</Button>
              </div>
            </article>
          ))}
        </div>

        <Card title={editingId ? 'Edit address' : 'Add a new address'} action={editingId ? <Button variant="ghost" icon="close" onClick={startNew}>Cancel</Button> : undefined}>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Address label" required hint="e.g. Kandy branch">
                {(id) => <Input id={id} value={form.label} onChange={set('label')} />}
              </Field>
              <Field label="For salon">
                {(id) => <Select id={id} value={form.salonId} onChange={set('salonId')} options={salonOptions} placeholder="Not linked to a salon" />}
              </Field>
              <Field label="Recipient name" required>
                {(id) => <Input id={id} value={form.recipientName} onChange={set('recipientName')} />}
              </Field>
              <Field label="Recipient phone" required>
                {(id) => <Input id={id} type="tel" value={form.phone} onChange={set('phone')} />}
              </Field>
            </div>
            <LocationFields value={form} onChange={(loc) => setForm({ ...form, ...loc })} streetLabel="Address line 1" />
            <Field label="Address line 2" hint="Landmark, floor or suite">
              {(id) => <Input id={id} value={form.line2} onChange={set('line2')} />}
            </Field>
            <Field label="Notes for the driver" hint="Unloading, access, timing">
              {(id) => <Textarea id={id} value={form.driverNotes} onChange={set('driverNotes')} />}
            </Field>
            <label className="flex items-center gap-2 text-body-md">
              <input type="checkbox" checked={form.isDefault} onChange={(e) => setForm({ ...form, isDefault: e.target.checked })} className="h-4 w-4 accent-primary-container" />
              Use as my default delivery address
            </label>
            {(formError || save.error) && <Alert tone="error">{formError ?? save.error}</Alert>}
            <Button type="submit" variant="accent" icon="save" full loading={save.busy}>{editingId ? 'Save changes' : 'Save address'}</Button>
          </form>
        </Card>
      </div>

      <Modal open={!!toDelete} title="Delete this address?" onClose={() => setToDelete(null)}>
        <p className="text-body-md">“{toDelete?.label}” will be removed from your list. Orders already placed keep their address.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setToDelete(null)}>Cancel</Button>
          <Button variant="danger" icon="delete" loading={action.busy} onClick={remove}>Delete</Button>
        </div>
      </Modal>
    </div>
  );
}
