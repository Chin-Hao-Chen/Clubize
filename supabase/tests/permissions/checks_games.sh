# 共享資料（二）：行程與出席、聯盟、比賽與記錄、成績
source "$(dirname "$0")/lib.sh"
EV() { echo "'[{\"seq\":$1,\"inning\":1,\"half\":\"top\",\"type\":\"pitch\",\"payload\":{}}$( [[ -n $2 ]] && echo ",{\"seq\":$2,\"inning\":1,\"half\":\"top\",\"type\":\"pitch\",\"payload\":{}}")]'"; }
ST() { echo "'[{\"player_id\":\"$PK\",\"batting\":{\"h\":$1,\"ab\":3}}]'"; }

# 行程：只有俱樂部成員看得到；教練可以直接新增
t x  0 "select count(*) from events where id='$E3'"
t g3 1 "select count(*) from events where id='$E3'"
t s3 ok "insert into events (club_id, kind, title, starts_at) values ('$C3','practice','P',now())"
t g3 fail "insert into events (club_id, kind, title, starts_at) values ('$C3','practice','P',now())"
t a2 0 "with u as (update events set title='x' where id='$E3' returning 1) select count(*) from u"
t s3 1 "with u as (update events set title='x' where id='$E3' returning 1) select count(*) from u"
# 出缺席：本人、家長、教練可以回覆；點名只有教練
t g3 ok "select set_rsvp('$E3','$PK','no','sick')"
t g3 fail "select set_rsvp('$E3','$PM','yes',null)"
t p1 fail "select set_rsvp('$E3','$PK','yes',null)"
t p1 ok "select set_rsvp('$E1','$PU','yes',null)"
t s3 ok "select set_rsvp('$E3','$PM','maybe',null)"
t g3 fail "select set_rsvp('$E3','$PK','perhaps',null)"
t s3 t "select set_check_in('$E3','$PK',true); select checked_in from attendance where event_id='$E3' and player_id='$PK'"
t g3 fail "select set_check_in('$E3','$PK',true)"
t a2 fail "select set_check_in('$E3','$PK',true)"
t g3 1 "select set_rsvp('$E3','$PK','no','sick'); select count(*) from attendance where event_id='$E3'"
t a2 0 "$(as g3); select set_rsvp('$E3','$PK','no','sick'); $(as a2); select count(*) from attendance"
t g3 fail "insert into attendance (event_id, player_id, rsvp) values ('$E3','$PK','yes')"
# 聯盟：公開讀取；主辦方審核報名，俱樂部只能報名自己的球隊
t x  1 "select count(*) from seasons"
t a1 pending "select submit_entry('$S1','$D1','$T1'); select status from season_entries where team_id='$T1'"
t a2 fail "select submit_entry('$S1','$D1','$T1')"
t o1 approved "select review_entry('$S1','$T2',true); select status from season_entries where team_id='$T2'"
t a2 fail "select review_entry('$S1','$T2',true)"
t a3 0 "with u as (update season_entries set status='approved' where team_id='$T2' returning 1) select count(*) from u"
t x  ok "select create_league('New league','CH')"
t o1 1 "with u as (update leagues set name='L' where id='$L1' returning 1) select count(*) from u"
t a3 0 "with u as (update leagues set name='L' where id='$L1' returning 1) select count(*) from u"
# 比賽：同一天同兩隊視為同一場；官方賽一定要有賽季
t s3 $GM "select find_or_create_game('$T2','$T3','2026-12-01 18:00+01','official','$S1',null)"
t s3 fail "select find_or_create_game('$T3','$T2','2026-12-05 14:00+01','official',null,null)"
t a2 ok "select find_or_create_game('$T2','$T3','2026-12-06 14:00+01','friendly',null,null)"
t x  fail "select find_or_create_game('$T2','$T3','2026-12-06 14:00+01','friendly',null,null)"
t g3 fail "select find_or_create_game('$T3','$T2','2026-12-06 14:00+01','friendly',null,null)"
t s3 fail "insert into games (home_team_id, away_team_id, starts_at, kind) values ('$T3','$T2',now(),'friendly')"
t x  1 "select count(*) from games where id='$GM'"
# 記錄：每隊一份，只有自己球隊的教練能開；記分員以外的人要先接手
t a3 $R3 "select start_record('$GM','$T3')"
t a2 fail "select start_record('$GM','$T3')"
t a2 fail "select append_events('$R3',$(EV 1))"
t a3 fail "select append_events('$R3',$(EV 1))"
t a3 1 "select take_over_record('$R3'); select append_events('$R3',$(EV 1))"
t s3 2 "select append_events('$R3',$(EV 1 2))"
t s3 2 "select append_events('$R3',$(EV 1)); select append_events('$R3',$(EV 1 2)); select count(*) from game_events where record_id='$R3'"
t o1 fail "select append_events('$R3',$(EV 1))"
t s3 fail "insert into game_events (record_id, seq, inning, half, type) values ('$R3',1,1,'top','pitch')"
t o1 0 "with u as (update games set home_score=99 where id='$GM' returning 1) select count(*) from u"
t x  0 "select count(*) from game_events"
t s3 ok "insert into game_lineups (record_id, side, player_id, batting_order, position, is_starter) values ('$R3','home','$PK',1,'P',true)"
t a2 fail "insert into game_lineups (record_id, side, player_id, batting_order, position, is_starter) values ('$R3','home','$PK',1,'P',true)"
t s3 fail "select finalize_record('$RF2',1,0,'[]')"   # 已經定案
# 兩隊各記一份：比分不同就標為有爭議，主辦方決定採用哪一份
t s3 disputed "select finalize_record('$R3',5,3,$(ST 2)); $(as a2); select finalize_record('$R2',4,3,$(ST 1)); select review from games where id='$GM'"
t s3 pending "select finalize_record('$R3',5,3,$(ST 2)); $(as a2); select finalize_record('$R2',5,3,$(ST 1)); select review from games where id='$GM'"
t s3 0 "select finalize_record('$R3',5,3,$(ST 2)); $(as a2); select finalize_record('$R2',4,3,$(ST 1)); select count(*) from player_career_stats where player_id='$PK'"
t s3 2 "select finalize_record('$R3',5,3,$(ST 2)); $(as a2); select finalize_record('$R2',4,3,$(ST 1)); $(as o1); select choose_official_record('$GM','$R3'); select total from player_career_stats where player_id='$PK' and stat='batting.h'"
t s3 5 "select finalize_record('$R3',5,3,$(ST 2)); $(as o1); select choose_official_record('$GM','$R3'); select home_score from games where id='$GM'"
t s3 fail "select finalize_record('$R3',5,3,$(ST 2)); select choose_official_record('$GM','$R3')"
t a2 fail "$(as s3); select finalize_record('$R3',5,3,$(ST 2)); $(as a2); select choose_official_record('$GM','$R3')"
t s3 1 "select finalize_record('$R3',5,3,$(ST 2)); $(as o1); select choose_official_record('$GM','$R3'); select games from player_season_stats where player_id='$PK' and stat='batting.h' and season_id='$S1'"
# 友誼賽：只有一個俱樂部在管（對手是自己代管的訪客隊）就直接採用；兩個俱樂部要都選同一份
t a3 $RF "select finalize_record('$RF',1,0,'[]'); select choose_official_record('$GF','$RF'); select official_record_id from games where id='$GF'"
t a3 none "select choose_official_record('$GF2','$RF2'); select coalesce(official_record_id::text,'none') from games where id='$GF2'"
t a3 $RF2 "select choose_official_record('$GF2','$RF2'); $(as a2); select choose_official_record('$GF2','$RF2'); select official_record_id from games where id='$GF2'"
t x  fail "select choose_official_record('$GF2','$RF2')"
t o1 fail "select choose_official_record('$GF2','$RF2')"
# 友誼賽與官方賽分開統計
t a3 friendly "select finalize_record('$RF',1,0,$(ST 1)); select choose_official_record('$GF','$RF'); select kind from player_career_stats where player_id='$PK' and stat='batting.h'"
# 合併球員時，成績與出缺席跟著移過去
t a3 1 "select request_player_merge('$PK','$PG'); select count(*) from player_record_stats where player_id='$PK' and record_id='$RF'"
t a3 0 "select request_player_merge('$PK','$PG'); select count(*) from player_record_stats where player_id='$PG'"

echo "games: pass=$pass fail=$fail"; [[ $fail == 0 ]]
