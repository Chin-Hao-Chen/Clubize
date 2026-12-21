import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  FIELD_POSITIONS,
  replay,
  type GameEvent,
  type GameState,
  type LineupInput,
  type Pos,
  type Side,
  type StoredEvent,
} from "@/lib/scoring/engine";
import {
  applyOps,
  dropPendingInsert,
  sameEvent,
  type Op,
} from "@/lib/scoring/queue";
import { type GameRules } from "@/lib/scoring/rules";
import { errorsBy } from "@/lib/scoring/box";
import { aggregate, emptyBatting, emptyPitching } from "@/lib/scoring/stats";
import { supabase } from "@/lib/supabase";
import { loadRoster, type RosterPlayer } from "@/lib/teams";
import { must } from "@/lib/use-load";

export type { RosterPlayer };

// 記錄的賽前設定：雙方打序與守位、局數；沒有名單的一方用「第 N 棒」代替（slots）
export type RecordSetup = {
  innings: number;
  lineups: [LineupInput, LineupInput];
  slots: [number, number];
};

type TeamRef = { name: string; club_id: string } | null;
export type GameRow = {
  id: string;
  status: "scheduled" | "live" | "final" | "cancelled";
  kind: "official" | "friendly";
  competition: string | null;
  starts_at: string;
  home_team_id: string;
  away_team_id: string;
  home_score: number | null;
  away_score: number | null;
  home: TeamRef;
  away: TeamRef;
};
export type RecordRow = {
  id: string;
  team_id: string;
  scorer_user_id: string | null;
  locked_at: string;
  status: "live" | "final";
  home_score: number | null;
  away_score: number | null;
  setup: RecordSetup | null;
};
export type GameContext = {
  game: GameRow;
  record: RecordRow | null;
  ourTeamId: string | null; // 這個俱樂部在這場比賽的球隊
  rules: GameRules;
  innings: number;
  rosters: [RosterPlayer[], RosterPlayer[]];
  players: Record<string, RosterPlayer>;
  lineups: [LineupInput, LineupInput] | null;
  events: StoredEvent[];
  going: string[];
};

export const GAME_SELECT =
  "id, status, kind, competition, starts_at, home_team_id, away_team_id, home_score, away_score, home:teams!games_home_team_id_fkey(name, club_id), away:teams!games_away_team_id_fkey(name, club_id)";

// 比賽列表：附上每份記錄的狀態與比分。games 和 game_records 之間有兩條關聯，要指定用 game_id 這條
export const GAME_LIST_SELECT = `${GAME_SELECT}, records:game_records!game_records_game_id_fkey(status, home_score, away_score)`;

// 俱樂部比賽採用草野球規則：打序人數彈性，只有投手一定要排；換下的人不能再上場
export const clubRules = (innings: number): GameRules => ({
  innings,
  reentry: false,
  flexLineup: true,
  timeLimit: null,
});

export const DEFAULT_SLOTS = 9;
const slotId = (side: Side, n: number) => `slot:${side}:${n}`;
export const isSlot = (id: string) => id.startsWith("slot:");

// 沒有名單的一方：第 1～N 棒，守位依序填入
export function slotLineup(side: Side, n: number): LineupInput {
  const order = Array.from({ length: n }, (_, i) => slotId(side, i + 1));
  const def: Record<string, Pos> = {};
  order.forEach((id, i) => {
    if (i < FIELD_POSITIONS.length) def[id] = FIELD_POSITIONS[i];
  });
  return { order, bench: [], def, pitcher: null };
}

export function slotPlayers(
  side: Side,
  n: number,
  slotName: (n: number) => string,
): RosterPlayer[] {
  return Array.from({ length: n }, (_, i) => ({
    id: slotId(side, i + 1),
    name: slotName(i + 1),
    number: null,
    positions: [],
  }));
}

type EventRow = { seq: number; payload: GameEvent };

export async function loadGameContext(
  gameId: string,
  clubId: string,
  slotName: (n: number) => string,
): Promise<GameContext> {
  const game = await must<GameRow>(
    supabase.from("games").select(GAME_SELECT).eq("id", gameId).single(),
  );
  const records = await must<RecordRow[]>(
    supabase
      .from("game_records")
      .select(
        "id, team_id, scorer_user_id, locked_at, status, home_score, away_score, setup",
      )
      .eq("game_id", gameId),
  );
  const ours = [game.home_team_id, game.away_team_id].filter(
    (id) =>
      (id === game.home_team_id ? game.home : game.away)?.club_id === clubId,
  );
  // 兩隊都是自己俱樂部時，用已經開始記的那份；都沒有就用主隊
  const record = records.find((r) => ours.includes(r.team_id)) ?? null;
  const ourTeamId =
    record?.team_id ??
    ours.find((id) => id === game.home_team_id) ??
    ours[0] ??
    null;
  const [away, home] = await Promise.all([
    loadRoster(game.away_team_id),
    loadRoster(game.home_team_id),
  ]);
  const setup = record?.setup ?? null;
  const innings = setup?.innings ?? 7;
  const rosters: [RosterPlayer[], RosterPlayer[]] = [
    setup?.slots[0] ? slotPlayers(0, setup.slots[0], slotName) : away,
    setup?.slots[1] ? slotPlayers(1, setup.slots[1], slotName) : home,
  ];
  const players: Record<string, RosterPlayer> = {};
  for (const p of [...rosters[0], ...rosters[1]]) players[p.id] = p;
  const events = record
    ? (
        await must<EventRow[]>(
          supabase
            .from("game_events")
            .select("seq, payload")
            .eq("record_id", record.id)
            .order("seq"),
        )
      ).map((r) => ({ seq: r.seq, ev: r.payload }))
    : [];
  return {
    game,
    record,
    ourTeamId,
    rules: clubRules(innings),
    innings,
    rosters,
    players,
    lineups: setup?.lineups ?? null,
    events,
    going: [],
  };
}

export const playerLabel = (
  players: Record<string, RosterPlayer>,
  id: string | null | undefined,
) => {
  if (!id) return "—";
  const p = players[id];
  if (!p || (!p.name && !p.number)) return "?";
  if (!p.name) return `#${p.number}`;
  return p.number ? `#${p.number} ${p.name}` : p.name;
};

// 完成比賽時要存的個人成績：只給資料庫裡真的有的球員（不含「第 N 棒」）
export function recordStats(ctx: GameContext, state: GameState) {
  const totals = aggregate([
    {
      id: ctx.game.id,
      teams: [ctx.game.away_team_id, ctx.game.home_team_id],
      state,
      final: true,
    },
  ]);
  const errs = errorsBy(state);
  // 只有守備失誤、沒有打擊或投球紀錄的人也要存
  for (const pid of errs.keys())
    if (!totals.has(pid))
      totals.set(pid, { pid, team: "", bat: emptyBatting(), pit: emptyPitching() });
  return [...totals.values()]
    .filter((x) => !isSlot(x.pid) && ctx.players[x.pid])
    .map((x) => {
      const e = errs.get(x.pid) ?? 0;
      return { player_id: x.pid, batting: x.bat, pitching: x.pit, fielding: e ? { e } : {} };
    });
}

// ───────────── 記分員：本機佇列＋自動同步（球場沒網路也能繼續記） ─────────────

const queueKey = (id: string) => `clubize.score.queue.${id}`;
const cacheKey = (id: string) => `clubize.score.events.${id}`;

class SyncConflict extends Error {}

export type SyncError = "conflict" | "takenOver" | string;

export function useScorer(ctx: GameContext) {
  const recordId = ctx.record?.id ?? "";
  // 佇列綁定這次取得記分權的時間：被接手又拿回來時，不會送出舊的佇列
  const lockKey = `${recordId}.${ctx.record?.locked_at ?? ""}`;
  const [server, setServer] = useState<StoredEvent[]>(ctx.events);
  const [ops, setOps] = useState<Op[]>([]);
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const [syncError, setSyncError] = useState<SyncError | null>(null);
  const opsRef = useRef<Op[]>([]);
  const flushing = useRef<Promise<void> | null>(null);

  // 啟動時讀回上次沒送出的動作；伺服器讀不到（離線）時用快取
  useEffect(() => {
    (async () => {
      const raw = await AsyncStorage.getItem(queueKey(lockKey));
      const saved: Op[] = raw ? JSON.parse(raw) : [];
      opsRef.current = saved;
      setOps(saved);
      if (!ctx.events.length) {
        const cached = await AsyncStorage.getItem(cacheKey(recordId));
        if (cached) setServer(JSON.parse(cached));
      }
      setReady(true);
    })();
  }, [recordId, lockKey, ctx.events.length]);

  const events = useMemo(() => applyOps(server, ops), [server, ops]);
  const state = useMemo(
    () => (ctx.lineups ? replay(ctx.lineups, ctx.innings, events) : null),
    [ctx.lineups, ctx.innings, events],
  );

  const persist = useCallback(
    async (next: Op[]) => {
      opsRef.current = next;
      setOps(next);
      await AsyncStorage.setItem(queueKey(lockKey), JSON.stringify(next));
    },
    [lockKey],
  );

  const flush = useCallback((): Promise<void> => {
    if (flushing.current) return flushing.current;
    if (!recordId) return Promise.resolve();
    const run = (async () => {
      try {
        let synced = server;
        while (opsRef.current.length) {
          const o = opsRef.current[0];
          if (o.op === "ins") {
            const { data: maxSeq, error } = await supabase.rpc(
              "append_events",
              {
                p_record_id: recordId,
                p_events: [
                  {
                    seq: o.seq,
                    inning: o.inning,
                    half: o.half,
                    type: o.ev.t,
                    payload: o.ev,
                  },
                ],
              },
            );
            if (error) throw error;
            // 序號已存在時伺服器會略過：確認伺服器上這一筆就是我們的，不是另一台裝置寫的
            const { data: row, error: e2 } = await supabase
              .from("game_events")
              .select("payload")
              .eq("record_id", recordId)
              .eq("seq", o.seq)
              .maybeSingle();
            if (e2) throw e2;
            if (!sameEvent(row?.payload, o.ev) || (maxSeq as number) < o.seq)
              throw new SyncConflict();
          } else {
            const { error } = await supabase.rpc("undo_events", {
              p_record_id: recordId,
              p_from_seq: o.seq,
            });
            if (error) throw error;
          }
          synced = applyOps(synced, [o]);
          setServer(synced);
          // 上傳途中可能按了上一步而改動佇列，所以用物件本身移除
          await persist(opsRef.current.filter((x) => x !== o));
        }
        await AsyncStorage.setItem(cacheKey(recordId), JSON.stringify(synced));
        setOffline(false);
        setSyncError(null);
      } catch (e) {
        const msg =
          e && typeof e === "object" && "message" in e
            ? String((e as { message: unknown }).message)
            : "";
        if (e instanceof SyncConflict) {
          // 以伺服器為準：重新讀取，丟掉這台還沒送出的動作
          const rows = await supabase
            .from("game_events")
            .select("seq, payload")
            .eq("record_id", recordId)
            .order("seq");
          if (!rows.error) {
            const fresh = (rows.data as EventRow[]).map((r) => ({
              seq: r.seq,
              ev: r.payload,
            }));
            setServer(fresh);
            await AsyncStorage.setItem(
              cacheKey(recordId),
              JSON.stringify(fresh),
            );
            await persist([]);
          }
          setSyncError("conflict");
          setOffline(false);
        } else if (msg.includes("not scorer")) {
          setSyncError("takenOver");
          setOffline(false);
        } else if (
          e &&
          typeof e === "object" &&
          "code" in e &&
          (e as { code?: string }).code
        ) {
          // 伺服器拒絕（權限等），重試也不會成功
          setSyncError(msg || "error");
          setOffline(false);
        } else {
          setOffline(true);
        }
      } finally {
        flushing.current = null;
      }
    })();
    flushing.current = run;
    return run;
  }, [recordId, persist, server]);

  // 有待送出的動作時，每 5 秒重試一次
  useEffect(() => {
    if (!ready || syncError === "takenOver") return;
    flush();
    if (!ops.length) return;
    const timer = setInterval(flush, 5000);
    return () => clearInterval(timer);
  }, [ready, ops.length, flush, syncError]);

  const push = useCallback(
    async (ev: GameEvent) => {
      if (!state || !ready || syncError === "takenOver") return;
      const seq = (events.at(-1)?.seq ?? 0) + 1;
      await persist([
        ...opsRef.current,
        {
          op: "ins",
          seq,
          ev,
          inning: state.inning,
          half: state.top ? "top" : "bottom",
        },
      ]);
    },
    [events, persist, state, ready, syncError],
  );

  const undo = useCallback(async () => {
    const last = events.at(-1);
    if (!last || syncError === "takenOver") return;
    await persist(
      dropPendingInsert(opsRef.current, last.seq, flushing.current !== null),
    );
  }, [events, persist, syncError]);

  const finish = useCallback(async () => {
    if (!state || !ctx.record) return null;
    await flush();
    // 剛剛那次可能是在等先前已經開始的上傳，再送一次剩下的
    if (opsRef.current.length) await flush();
    if (opsRef.current.length) return "offline";
    const { error } = await supabase.rpc("finalize_record", {
      p_record_id: ctx.record.id,
      p_home_score: state.score[1],
      p_away_score: state.score[0],
      p_stats: recordStats(ctx, state),
    });
    if (error) return error.message;
    // 只有一個俱樂部在記這場時直接成為正式記錄；兩邊都在記時要等對方也選（失敗不影響完成）
    await supabase.rpc("choose_official_record", {
      p_game_id: ctx.game.id,
      p_record_id: ctx.record.id,
    });
    await AsyncStorage.multiRemove([queueKey(lockKey), cacheKey(recordId)]);
    return null;
  }, [ctx, flush, lockKey, recordId, state]);

  return {
    state,
    events,
    ready,
    pending: ops.length,
    offline,
    syncError,
    push,
    undo,
    finish,
    canUndo: events.length > 0,
  };
}

// ───────────── 觀看：讀事件並即時更新 ─────────────

export function useGameFeed(
  gameId: string,
  clubId: string,
  slotName: (n: number) => string,
) {
  const [ctx, setCtx] = useState<GameContext | null>(null);
  const [error, setError] = useState<string | null>(null);
  const slotRef = useRef(slotName);
  useEffect(() => {
    slotRef.current = slotName;
  });
  const load = useCallback(async () => {
    try {
      setCtx(await loadGameContext(gameId, clubId, slotRef.current));
      setError(null);
    } catch (e) {
      // 讀不到就維持上一次的畫面
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [gameId, clubId]);

  const recordId = ctx?.record?.id ?? null;
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    const channel = supabase.channel(`game-${gameId}`);
    channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "game_records",
        filter: `game_id=eq.${gameId}`,
      },
      () => load(),
    );
    channel.on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "games",
        filter: `id=eq.${gameId}`,
      },
      () => load(),
    );
    if (recordId)
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "game_events",
          filter: `record_id=eq.${recordId}`,
        },
        () => load(),
      );
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [gameId, recordId, load]);

  const state: GameState | null = useMemo(
    () => (ctx?.lineups ? replay(ctx.lineups, ctx.innings, ctx.events) : null),
    [ctx],
  );
  return { ctx, state, error, reload: load };
}
