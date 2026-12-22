import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

// supabase-js 對同名頻道會回傳已經訂閱的那一個，再加監聽就丟錯；首頁和比賽頁會同時看同一場，所以每次都用新名稱
let seq = 0;

/** 開始訂閱；連上、重新連上、從背景回到 App 時各通知一次，補上這段期間漏掉的變動。 */
function start(client: SupabaseClient, channel: RealtimeChannel, onChange: () => void): () => void {
  channel.subscribe((status) => {
    if (status === 'SUBSCRIBED') onChange();
  });
  const app = AppState.addEventListener('change', (s) => {
    if (s === 'active') onChange();
  });
  return () => {
    app.remove();
    void client.removeChannel(channel);
  };
}

/** 訂閱一場比賽的變動（記錄、比賽、記分事件）。回傳停止訂閱的函式。 */
export function watchGame(client: SupabaseClient, gameId: string, recordId: string | null, onChange: () => void): () => void {
  const channel = client.channel(`game-${gameId}-${++seq}`);
  channel.on('postgres_changes', { event: '*', schema: 'public', table: 'game_records', filter: `game_id=eq.${gameId}` }, onChange);
  channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'games', filter: `id=eq.${gameId}` }, onChange);
  if (recordId) {
    channel.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'game_events', filter: `record_id=eq.${recordId}` }, onChange);
    // 「上一步」會刪除事件；Realtime 不能用欄位過濾刪除，所以收到任何刪除都重讀
    channel.on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'game_events' }, onChange);
  }
  return start(client, channel, onChange);
}

/** 訂閱這些球隊的比賽狀態變動（開始、結束、取消）。回傳停止訂閱的函式。 */
export function watchClubGames(client: SupabaseClient, teamIds: string[], onChange: () => void): () => void {
  const channel = client.channel(`club-games-${++seq}`);
  for (const col of ['home_team_id', 'away_team_id']) {
    channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'games', filter: `${col}=in.(${teamIds.join(',')})` }, onChange);
  }
  return start(client, channel, onChange);
}
