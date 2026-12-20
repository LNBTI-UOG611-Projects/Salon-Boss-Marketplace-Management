import type { Metadata } from 'next';
import { CustomerGate } from '@/components/customer-gate';
import { ProfileView } from '@/components/views/profile-view';

export const metadata: Metadata = { title: 'My profile' };

/** H11 - My Profile. */
export default function AccountPage() {
  return (
    <CustomerGate>
      <ProfileView />
    </CustomerGate>
  );
}
