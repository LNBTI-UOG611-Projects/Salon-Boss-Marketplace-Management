'use client';

import type { CustomerProfileDto } from '@bossone/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { LanguagePreferenceCard } from '@/components/language-preference';
import { Alert, Button, Card, Field, Icon, Input, Modal, PageHeader, Spinner } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import { createClient } from '@/lib/supabase';
import { useAction, useApi } from '@/lib/use-api';

/** A10 - Edit personal profile (Stitch: boss_edit_personal_profile_*). */
export default function EditProfilePage() {
  const { data, error, setData } = useApi<CustomerProfileDto>('/account/profile');
  const [form, setForm] = useState({ fullName: '', designation: '', deskPhone: '' });
  const [newEmail, setNewEmail] = useState('');
  const [emailNotice, setEmailNotice] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const save = useAction();
  const email = useAction();

  useEffect(() => {
    if (data) setForm({ fullName: data.fullName ?? '', designation: data.designation ?? '', deskPhone: data.deskPhone ?? '' });
  }, [data]);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) return <Spinner />;

  const dirty = form.fullName !== (data.fullName ?? '') || form.designation !== (data.designation ?? '') || form.deskPhone !== (data.deskPhone ?? '');
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      fullName: form.fullName.trim() || undefined,
      designation: form.designation.trim() || undefined,
      deskPhone: form.deskPhone.trim() || undefined,
    };
    const res = await save.run(() => apiFetch<CustomerProfileDto>('/account/profile', { method: 'PATCH', body: JSON.stringify(body) }));
    if (res) setData(res);
  }

  async function changeEmail() {
    const res = await email.run(async () => {
      const { error: authError } = await createClient().auth.updateUser({ email: newEmail.trim() });
      if (authError) throw new Error(authError.message);
      return true;
    });
    if (res) {
      setEmailNotice(`We sent confirmation links to ${data!.email} and ${newEmail}. Your email changes after you confirm.`);
      setNewEmail('');
    }
  }

  return (
    <div className="space-y-space-lg">
      <PageHeader eyebrow="Account" title="Edit personal profile" description="Your legal name and NIC are part of identity verification and can't be changed here." />

      <LanguagePreferenceCard />

      <form onSubmit={submit}>
        <Card title="Personal details">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Display name" required>
              {(id) => <Input id={id} value={form.fullName} onChange={set('fullName')} />}
            </Field>
            <Field label="Role / designation" hint="e.g. Salon Director">
              {(id) => <Input id={id} value={form.designation} onChange={set('designation')} />}
            </Field>
            <Field label="Desk or WhatsApp phone" hint="Optional">
              {(id) => <Input id={id} type="tel" value={form.deskPhone} onChange={set('deskPhone')} />}
            </Field>
            <Field label="Legal name (from verification)">
              {(id) => <Input id={id} disabled value={data.fullLegalName ?? 'Not submitted yet'} />}
            </Field>
          </div>
          {save.error && <div className="mt-3"><Alert tone="error">{save.error}</Alert></div>}
          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="secondary" disabled={!dirty} onClick={() => setConfirmDiscard(true)}>Discard changes</Button>
            <Button type="submit" icon="save" loading={save.busy} disabled={!dirty}>Save changes</Button>
          </div>
        </Card>
      </form>

      <div className="grid gap-space-lg md:grid-cols-2">
        <Card title="Email address">
          <p className="flex items-center gap-2 text-body-md">
            {data.email}
            {data.emailVerified && <Icon name="verified" filled className="text-green-700" />}
          </p>
          <div className="mt-4 flex gap-2">
            <Input type="email" placeholder="New email address" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
            <Button variant="secondary" loading={email.busy} disabled={!newEmail.includes('@')} onClick={changeEmail}>Change</Button>
          </div>
          {email.error && <div className="mt-3"><Alert tone="error">{email.error}</Alert></div>}
          {emailNotice && <div className="mt-3"><Alert tone="info">{emailNotice}</Alert></div>}
        </Card>

        <Card title="Mobile phone">
          <p className="flex items-center gap-2 text-body-md">
            {data.phone ?? 'Not added'}
            {data.phoneVerified && <Icon name="verified" filled className="text-green-700" />}
          </p>
          <p className="mt-2 text-body-sm text-on-surface-variant">Used for order and delivery SMS updates. Changing it needs a new SMS code.</p>
          <Link href="/register" className="mt-4 inline-flex items-center gap-1 text-label-lg text-primary hover:underline">
            <Icon name="sms" /> {data.phoneVerified ? 'Change phone number' : 'Verify phone number'}
          </Link>
        </Card>
      </div>

      <Modal open={confirmDiscard} title="Discard changes?" onClose={() => setConfirmDiscard(false)}>
        <p className="text-body-md">Your unsaved edits will be lost.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmDiscard(false)}>Keep editing</Button>
          <Button variant="danger" onClick={() => { setForm({ fullName: data.fullName ?? '', designation: data.designation ?? '', deskPhone: data.deskPhone ?? '' }); setConfirmDiscard(false); }}>Discard</Button>
        </div>
      </Modal>
    </div>
  );
}
