import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RegisterFlow } from '@/components/register/register-flow';

export const metadata: Metadata = { title: 'Create your account' };

/** R01-R05 - customer registration (account, contact & location, identity, preferences, success). */
export default function RegisterPage() {
  return (
    <Suspense>
      <RegisterFlow />
    </Suspense>
  );
}
