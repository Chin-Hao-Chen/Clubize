import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ChoiceChips, TextField } from '@/components/form';
import { Button, Card, Chip, Divider, Row, T } from '@/components/ui';
import { useJudoActions, useJudoGrades, useJudoProfile, useJudoProgress, usePermissions } from '@/data/queries';
import { JUDO_GRADES, type JudoGrade, type JudoProfile, type JudoProgress, type Player } from '@/data/types';
import { useLang } from '@/i18n/useLang';
import { showError } from '@/lib/confirm';
import { addDays, clubDateKey, parseSwissDate, toSwissDate } from '@/lib/dates';
import { radius, space } from '@/theme/palette';
import { useTheme } from '@/theme/ThemeProvider';

import { BELT_COLOR } from './grades';

/** Days before the licence runs out when the app starts warning. */
const LICENCE_WARN_DAYS = 30;

/** A small belt in the grade's colour. */
export function Belt({ grade, width = 36 }: { grade: JudoGrade | null; width?: number }) {
  const { colors } = useTheme();
  const color = grade ? BELT_COLOR[grade] : BELT_COLOR['6kyu'];
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{ width, height: 10, borderRadius: 3, backgroundColor: color, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line }}
    />
  );
}

export function useGradeName() {
  const { t } = useLang();
  return (g: JudoGrade | null) => (g ? t(`judo.grade.${g}`) : t('judo.noGrade'));
}

/** Short line for rosters: the belt, plus whether the judoka is ready for the next grading. */
export function progressLabel(p: JudoProgress, t: ReturnType<typeof useLang>['t']): string {
  if (!p.nextGrade) return '';
  if (p.eligible) return t('judo.ready');
  if (p.minSessions !== null && p.sessions < p.minSessions) return t('judo.classesLeft', { count: p.minSessions - p.sessions });
  return '';
}

/** Judo module on a judoka's page: belt and progress, grading history, licence. */
export function JudoPlayerSections({ player }: { player: Player }) {
  const perms = usePermissions();
  const isStaff = perms.canEditTeam(player.teamId);
  return (
    <>
      <GradeCard player={player} isStaff={isStaff} />
      <LicenceCard player={player} isStaff={isStaff} />
    </>
  );
}

function GradeCard({ player, isStaff }: { player: Player; isStaff: boolean }) {
  const { t } = useLang();
  const { colors } = useTheme();
  const gradeName = useGradeName();
  const progress = useJudoProgress(player.id);
  const grades = useJudoGrades(player.id);
  const [adding, setAdding] = useState(false);
  const p = progress.data;
  const ratio = p?.minSessions ? Math.min(1, p.sessions / p.minSessions) : null;
  const tooYoung = !!p && p.minAge !== null && p.age !== null && p.age < p.minAge;

  return (
    <Card>
      <T variant="heading">{t('judo.belt')}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Belt grade={p?.grade ?? null} width={48} />
        <View style={{ flex: 1 }}>
          <T variant="bodyStrong">{gradeName(p?.grade ?? null)}</T>
          {p?.awardedOn ? <T variant="caption">{t('judo.since', { date: toSwissDate(p.awardedOn) })}</T> : null}
        </View>
      </View>

      {p?.nextGrade ? (
        <View style={{ gap: 6 }}>
          <Divider />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <T variant="smallStrong" style={{ flex: 1 }}>{t('judo.next', { grade: gradeName(p.nextGrade) })}</T>
            {p.eligible ? <Chip label={t('judo.ready')} tone="ok" /> : null}
          </View>
          {ratio !== null ? (
            <View
              style={[styles.track, { backgroundColor: colors.line2 }]}
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: p.minSessions!, now: Math.min(p.sessions, p.minSessions!) }}>
              <View style={[styles.fill, { width: `${Math.round(ratio * 100)}%`, backgroundColor: p.eligible ? colors.okFg : colors.accentText }]} />
            </View>
          ) : null}
          <T variant="small">
            {p.minSessions !== null
              ? t('judo.classesOf', { count: p.sessions, min: p.minSessions })
              : t('judo.classesSince', { count: p.sessions })}
          </T>
          {p.minAge !== null ? (
            <T variant="caption" style={tooYoung ? { color: colors.warnFg } : undefined}>{t('judo.minAge', { age: p.minAge })}</T>
          ) : null}
          <T variant="caption">{t('judo.classesHint')}</T>
        </View>
      ) : null}

      {grades.data?.length ? (
        <View style={{ gap: 4 }}>
          <Divider />
          <T variant="smallStrong">{t('judo.history')}</T>
          {grades.data.map((g) => (
            <Row
              key={g.grade}
              left={<Belt grade={g.grade} />}
              title={gradeName(g.grade)}
              subtitle={[toSwissDate(g.awardedOn), g.examiner].filter(Boolean).join(' · ')}
            />
          ))}
        </View>
      ) : null}

      {isStaff ? (
        adding ? (
          <AddGrade playerId={player.id} suggested={p?.nextGrade ?? '6kyu'} onDone={() => setAdding(false)} />
        ) : (
          <Button label={t('judo.addGrade')} icon="ribbon-outline" variant="secondary" onPress={() => setAdding(true)} />
        )
      ) : null}
    </Card>
  );
}

function AddGrade({ playerId, suggested, onDone }: { playerId: string; suggested: JudoGrade; onDone: () => void }) {
  const { t } = useLang();
  const gradeName = useGradeName();
  const save = useJudoActions();
  const [grade, setGrade] = useState<JudoGrade>(suggested);
  const [date, setDate] = useState(toSwissDate(clubDateKey(new Date())));
  const [examiner, setExaminer] = useState('');
  const dateKey = parseSwissDate(date);

  const submit = () => {
    if (!dateKey) return;
    save.mutate(
      { kind: 'grade', playerId, record: { grade, awardedOn: dateKey, examiner: examiner.trim() || null } },
      { onSuccess: onDone, onError: (e) => showError(t('common.error'), e.message) },
    );
  };

  return (
    <View style={{ gap: space.sm }}>
      <Divider />
      <ChoiceChips label={t('judo.gradePassed')} options={JUDO_GRADES.map((g) => ({ key: g, label: gradeName(g) }))} value={grade} onChange={setGrade} />
      <TextField label={t('judo.gradeDate')} value={date} onChangeText={setDate} placeholder="31.12.2026" error={date && !dateKey ? t('form.badDate') : null} keyboardType="numbers-and-punctuation" />
      <TextField label={t('judo.examiner')} value={examiner} onChangeText={setExaminer} autoCapitalize="words" maxLength={80} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button label={t('common.cancel')} variant="secondary" onPress={onDone} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label={t('editor.save')} icon="checkmark" onPress={submit} disabled={!dateKey || save.isPending} />
        </View>
      </View>
    </View>
  );
}

function LicenceCard({ player, isStaff }: { player: Player; isStaff: boolean }) {
  const { t } = useLang();
  const profile = useJudoProfile(player.id);
  const [editing, setEditing] = useState(false);
  const jp = profile.data;
  if (profile.isLoading || (!jp && !isStaff)) return null;

  const today = clubDateKey(new Date());
  const exp = jp?.licenceExpiresOn ?? null;
  const status = !exp ? null : exp < today ? 'expired' : exp <= addDays(today, LICENCE_WARN_DAYS) ? 'soon' : 'valid';

  return (
    <Card>
      <T variant="heading">{t('judo.licence')}</T>
      {editing ? (
        <EditLicence playerId={player.id} initial={jp} onDone={() => setEditing(false)} />
      ) : (
        <>
          {jp ? (
            <View style={{ gap: 4 }}>
              <T variant="small">{`${t('judo.weight')}: ${jp.weightCategory ?? '–'}`}</T>
              <T variant="small">{`${t('judo.licenceNumber')}: ${jp.licenceNumber ?? '–'}`}</T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
                <T variant="small">{`${t('judo.validUntil')}: ${exp ? toSwissDate(exp) : '–'}`}</T>
                {status === 'expired' ? <Chip label={t('judo.expired')} tone="warn" /> : null}
                {status === 'soon' ? <Chip label={t('judo.expiresSoon')} tone="warn" /> : null}
                {status === 'valid' ? <Chip label={t('judo.valid')} tone="ok" /> : null}
              </View>
            </View>
          ) : (
            <T variant="small">{t('judo.noLicence')}</T>
          )}
          <T variant="caption">{t('judo.licenceHint')}</T>
          {isStaff ? <Button label={t('judo.editLicence')} icon="create-outline" variant="secondary" onPress={() => setEditing(true)} /> : null}
        </>
      )}
    </Card>
  );
}

function EditLicence({ playerId, initial, onDone }: { playerId: string; initial: JudoProfile | null | undefined; onDone: () => void }) {
  const { t } = useLang();
  const save = useJudoActions();
  const [weight, setWeight] = useState(initial?.weightCategory ?? '');
  const [number, setNumber] = useState(initial?.licenceNumber ?? '');
  const [expires, setExpires] = useState(initial?.licenceExpiresOn ? toSwissDate(initial.licenceExpiresOn) : '');
  const expiresKey = expires.trim() ? parseSwissDate(expires) : null;
  const bad = !!expires.trim() && !expiresKey;

  const submit = () =>
    save.mutate(
      { kind: 'profile', playerId, profile: { weightCategory: weight.trim() || null, licenceNumber: number.trim() || null, licenceExpiresOn: expiresKey } },
      { onSuccess: onDone, onError: (e) => showError(t('common.error'), e.message) },
    );

  return (
    <View style={{ gap: space.sm }}>
      <TextField label={t('judo.weight')} value={weight} onChangeText={setWeight} placeholder="-57 kg" maxLength={20} />
      <TextField label={t('judo.licenceNumber')} value={number} onChangeText={setNumber} maxLength={40} />
      <TextField label={t('judo.validUntil')} value={expires} onChangeText={setExpires} placeholder="31.12.2026" error={bad ? t('form.badDate') : null} keyboardType="numbers-and-punctuation" />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button label={t('common.cancel')} variant="secondary" onPress={onDone} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label={t('editor.save')} icon="checkmark" onPress={submit} disabled={bad || save.isPending} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: radius.md, overflow: 'hidden' },
  fill: { height: '100%' },
});
