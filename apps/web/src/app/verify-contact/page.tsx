import { redirect } from 'next/navigation';

/** Contact verification is now step R02 of registration, which resumes where the customer left off. */
export default function VerifyContactPage() {
  redirect('/register');
}
