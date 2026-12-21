// 比賽列的欄位與查詢字串（不依賴 React Native，資料層與畫面都能用）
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
export const GAME_SELECT =
  "id, status, kind, competition, starts_at, home_team_id, away_team_id, home_score, away_score, home:teams!games_home_team_id_fkey(name, club_id), away:teams!games_away_team_id_fkey(name, club_id)";

// 比賽列表：附上每份記錄的狀態與比分。games 和 game_records 之間有兩條關聯，要指定用 game_id 這條
export const GAME_LIST_SELECT = `${GAME_SELECT}, records:game_records!game_records_game_id_fkey(status, home_score, away_score)`;

