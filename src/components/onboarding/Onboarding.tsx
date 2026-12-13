import { useState } from 'react';

import { SignIn } from '@/components/SignIn';
import { useDataActions, type SignUpRole } from '@/data/DataProvider';

import { Welcome } from './Welcome';

/** Signed out: pick a role, then create an account (or browse as a fan). */
export function Onboarding() {
  const { browseAsGuest, intendedRole, setIntendedRole } = useDataActions();
  const [step, setStep] = useState<'choose' | 'auth'>('choose');

  if (step === 'auth') {
    return <SignIn role={intendedRole} onBack={() => setStep('choose')} />;
  }
  return (
    <Welcome
      onChoose={(role: SignUpRole) => {
        if (role === 'fan') {
          setIntendedRole(null);
          browseAsGuest();
          return;
        }
        setIntendedRole(role);
        setStep('auth');
      }}
      onSignIn={() => {
        setIntendedRole(null);
        setStep('auth');
      }}
    />
  );
}
