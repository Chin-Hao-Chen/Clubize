import { PrivacyNotice } from '@/components/onboarding/PrivacyNotice';
import { Card, Loading, Screen } from '@/components/ui';
import { RequireRepo } from '@/data/DataProvider';
import { useClub } from '@/data/queries';

function PrivacyScreen() {
  const club = useClub();
  return (
    <Screen>
      <Card>
        <PrivacyNotice clubName={club.data?.name ?? ''} />
      </Card>
    </Screen>
  );
}

export default function PrivacyRoute() {
  return (
    <RequireRepo fallback={<Loading />}>
      <PrivacyScreen />
    </RequireRepo>
  );
}
