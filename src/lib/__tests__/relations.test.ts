import { lookup } from '@/i18n/lookup';
import { memberRelations, memberSubtitle } from '@/lib/relations';

const players = [
  { id: 'p1', name: '小明', user_id: null },
  { id: 'p2', name: '小華', user_id: null },
  { id: 'p3', name: '小美', user_id: null },
  { id: 'p4', name: '陳教練', user_id: 'coach' },
];
const zh = (k: string, v?: Record<string, string | number>) => lookup('zh-Hant', k, v);

describe('memberRelations', () => {
  it('finds self and children', () => {
    const g = [
      { player_id: 'p1', user_id: 'coach' },
      { player_id: 'p2', user_id: 'coach' },
      { player_id: 'p3', user_id: 'other' },
    ];
    expect(memberRelations('coach', players, g)).toEqual({ self: true, children: ['小明', '小華'] });
    expect(memberRelations('nobody', players, g)).toEqual({ self: false, children: [] });
  });
});

describe('memberSubtitle', () => {
  it('combines role, title, self and children', () => {
    expect(memberSubtitle(zh, '教練／職員', 'Head coach', { self: true, children: ['小明', '小華'] })).toBe(
      '教練／職員 · Head coach · 球員 · 小明、小華的家長',
    );
  });
  it('lists every child', () => {
    expect(memberSubtitle(zh, '成員', null, { self: false, children: ['小明', '小華', '小美'] })).toBe('成員 · 小明、小華、小美的家長');
  });
  it('shows only the role when nothing is linked', () => {
    expect(memberSubtitle(zh, '成員', null, { self: false, children: [] })).toBe('成員');
  });
  it('uses the language list separator', () => {
    const en = (k: string, v?: Record<string, string | number>) => lookup('en', k, v);
    expect(memberSubtitle(en, 'Member', null, { self: true, children: ['Tom', 'Ann'] })).toBe('Member · Player · Parent of Tom, Ann');
  });
});
