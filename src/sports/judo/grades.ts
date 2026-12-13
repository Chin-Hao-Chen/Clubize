import { JUDO_GRADES, type JudoGrade, type JudoGradeRecord, type JudoProgress } from '@/data/types';

/** Belt colours. Dan grades are black. */
export const BELT_COLOR: Record<JudoGrade, string> = {
  '6kyu': '#F4F4F2',
  '5kyu': '#F2C200',
  '4kyu': '#F08A00',
  '3kyu': '#2E9B45',
  '2kyu': '#1F5FBF',
  '1kyu': '#7A4A22',
  '1dan': '#111111',
  '2dan': '#111111',
  '3dan': '#111111',
  '4dan': '#111111',
  '5dan': '#111111',
};

export const gradeRank = (g: JudoGrade | null): number => (g ? JUDO_GRADES.indexOf(g) + 1 : 0);

export function nextGrade(g: JudoGrade | null): JudoGrade | null {
  return JUDO_GRADES[gradeRank(g)] ?? null;
}

export function currentGrade(records: JudoGradeRecord[]): JudoGradeRecord | null {
  return records.reduce<JudoGradeRecord | null>((best, r) => (gradeRank(r.grade) > gradeRank(best?.grade ?? null) ? r : best), null);
}

export type GradeRule = { grade: JudoGrade; minAge: number | null; minSessions: number | null };

/**
 * Same rules as judo_progress() in the database: classes are practices the judoka was checked
 * in at since the last grade; eligible when the next grade's age and class rules are met.
 */
export function computeProgress(input: {
  playerId: string;
  grades: JudoGradeRecord[];
  /** Dates (YYYY-MM-DD, club time) of practices attended. */
  attended: string[];
  age: number | null;
  rules: GradeRule[];
}): JudoProgress {
  const cur = currentGrade(input.grades);
  const next = nextGrade(cur?.grade ?? null);
  const rule = input.rules.find((r) => r.grade === next);
  const sessions = input.attended.filter((d) => !cur || d >= cur.awardedOn).length;
  const minAge = rule?.minAge ?? null;
  const minSessions = rule?.minSessions ?? null;
  return {
    playerId: input.playerId,
    grade: cur?.grade ?? null,
    awardedOn: cur?.awardedOn ?? null,
    sessions,
    age: input.age,
    nextGrade: next,
    minAge,
    minSessions,
    eligible:
      next !== null &&
      (minAge === null || (input.age !== null && input.age >= minAge)) &&
      (minSessions === null || sessions >= minSessions),
  };
}
