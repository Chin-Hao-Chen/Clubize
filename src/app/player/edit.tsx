import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';

import { ChoiceChips, TextField } from '@/components/form';
import { Button, Card, Empty, ErrorView, Loading, Screen, T } from '@/components/ui';
import { usePermissions, usePlayer, usePlayers, useSavePlayer, useTeam } from '@/data/queries';
import { POSITIONS, type Bats, type Player, type Position, type SportId, type Throws } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { showError } from '@/lib/confirm';
import { isValidJersey, jerseyTakenBy, normalizeJersey } from '@/lib/jersey';
import { sportConfig } from '@/sports';

/** Team staff and club admins: change a player's name, number, position and bats/throws. */
export default function EditPlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useLang();
  const perms = usePermissions();
  const player = usePlayer(id);
  const team = useTeam(player.data?.teamId ?? '');
  if (perms.loading || player.isLoading || (player.data && team.isLoading)) return <Loading />;
  if (player.error) return <ErrorView error={player.error} onRetry={player.refetch} />;
  const p = player.data!;
  if (!perms.canEditTeam(p.teamId)) return <Screen><Card><Empty text={t('playerEdit.notAllowed')} /></Card></Screen>;
  return <PlayerForm key={p.id} player={p} sport={team.data?.sport ?? 'baseball'} />;
}

function PlayerForm({ player: p, sport }: { player: Player; sport: SportId }) {
  const { t } = useLang();
  const save = useSavePlayer();
  const teammates = usePlayers(p.teamId);
  const baseball = sportConfig(sport).hasJerseyNumber;
  const [firstName, setFirstName] = useState(p.firstName);
  const [lastName, setLastName] = useState(p.lastName);
  const [jersey, setJersey] = useState(p.jerseyNumber ?? '');
  const [position, setPosition] = useState<Position | null>(p.position);
  const [bats, setBats] = useState<Bats | null>(p.bats);
  const [throws, setThrows] = useState<Throws | null>(p.throws);
  const [tried, setTried] = useState(false);

  const takenBy = baseball ? jerseyTakenBy(teammates.data ?? [], p.id, jersey) : null;
  const errors = {
    firstName: firstName.trim() ? null : t('editor.required'),
    lastName: lastName.trim() ? null : t('editor.required'),
    jersey: !isValidJersey(jersey)
      ? t('playerEdit.badNumber')
      : takenBy
        ? t('playerEdit.numberTaken', { name: `${takenBy.firstName} ${takenBy.lastName}` })
        : null,
  };
  const valid = !errors.firstName && !errors.lastName && !errors.jersey;
  // Toggle: tapping the selected chip clears it.
  const toggle = <K extends string>(set: (v: K | null) => void, current: K | null) => (k: K) => set(k === current ? null : k);

  const submit = () => {
    setTried(true);
    if (!valid) return;
    save.mutate(
      {
        playerId: p.id,
        input: {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          jerseyNumber: baseball ? normalizeJersey(jersey) : p.jerseyNumber,
          position: baseball ? position : p.position,
          bats: baseball ? bats : p.bats,
          throws: baseball ? throws : p.throws,
        },
      },
      {
        onSuccess: () => router.back(),
        onError: (e) => showError(t('common.error'), e.message === 'jersey_taken' ? t('playerEdit.numberTakenShort') : e.message),
      },
    );
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Stack.Screen options={{ title: t('playerEdit.title', { context: baseball ? undefined : sport }) }} />
      <Screen>
        <Card>
          <TextField label={t('playerEdit.firstName')} value={firstName} onChangeText={setFirstName} maxLength={60} autoCapitalize="words" error={tried ? errors.firstName : null} />
          <TextField label={t('playerEdit.lastName')} value={lastName} onChangeText={setLastName} maxLength={60} autoCapitalize="words" error={tried ? errors.lastName : null} />
        </Card>

        {baseball ? (
          <Card>
            <TextField
              label={t('playerEdit.number')}
              hint={t('playerEdit.numberHint')}
              value={jersey}
              onChangeText={setJersey}
              keyboardType="number-pad"
              maxLength={2}
              error={errors.jersey}
            />
            <ChoiceChips
              label={t('playerEdit.position')}
              hint={t('playerEdit.tapToClear')}
              options={POSITIONS.map((k) => ({ key: k, label: t(`positions.${k}`) }))}
              value={position}
              onChange={toggle(setPosition, position)}
            />
            <ChoiceChips
              label={t('playerEdit.bats')}
              options={(['R', 'L', 'S'] as const).map((k) => ({ key: k, label: t(`playerEdit.hand.${k}`) }))}
              value={bats}
              onChange={toggle(setBats, bats)}
            />
            <ChoiceChips
              label={t('playerEdit.throws')}
              options={(['R', 'L'] as const).map((k) => ({ key: k, label: t(`playerEdit.hand.${k}`) }))}
              value={throws}
              onChange={toggle(setThrows, throws)}
            />
          </Card>
        ) : null}

        <Button label={save.isPending ? t('common.saving') : t('editor.save')} icon="checkmark" onPress={submit} disabled={save.isPending} />
        <T variant="caption">{t('playerEdit.who')}</T>
      </Screen>
    </KeyboardAvoidingView>
  );
}
