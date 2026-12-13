import { JoinForm } from '@/components/onboarding/JoinForm';
import { Button, Card, Screen, T } from '@/components/ui';
import { useDataActions, useRepo } from '@/data/DataProvider';
import { useClub, useMe } from '@/data/queries';
import { useLang } from '@/i18n/useLang';

/** Fans and guests who want to become part of the club. */
export default function JoinScreen() {
  const { t } = useLang();
  const repo = useRepo();
  const me = useMe();
  const club = useClub();
  const { leaveGuest, setIntendedRole } = useDataActions();

  if (me.data?.access === 'guest') {
    return (
      <Screen>
        <Card>
          <T variant="heading">{t('join.guestTitle')}</T>
          <T variant="small">{t('join.guestBody')}</T>
          <Button
            label={t('join.createAccount')}
            onPress={() => {
              setIntendedRole(null);
              leaveGuest();
            }}
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <JoinForm embedded clubs={[{ clubId: repo.clubId, clubName: club.data?.name ?? '' }]} />
    </Screen>
  );
}
