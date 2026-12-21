import { PrivacyNotice } from '@/components/onboarding/PrivacyNotice';
import { Card, Screen } from '@/components/ui';
import { useClub } from '@/data/queries';

export default function PrivacyScreen() {
  const club = useClub();
  return (
    <Screen>
      <Card>
        <PrivacyNotice clubName={club.data?.name ?? ''} />
      </Card>
    </Screen>
  );
}
