# 記分：賽前設定與上一步
source "$(dirname "$0")/lib.sh"
SETUP="'{\"innings\":7}'"
LU() { echo "'[{\"player_id\":\"$1\",\"side\":\"home\",\"batting_order\":1,\"position\":\"P\",\"is_starter\":true}]'"; }
EVS="'[{\"seq\":1,\"inning\":1,\"half\":\"top\",\"type\":\"pitch\",\"payload\":{}},{\"seq\":2,\"inning\":1,\"half\":\"top\",\"type\":\"pitch\",\"payload\":{}},{\"seq\":3,\"inning\":1,\"half\":\"top\",\"type\":\"pitch\",\"payload\":{}}]'"

# 賽前設定：只有目前記分員，名單只能放這隊的有效名單球員
t s3 7 "select set_record_setup('$RF',$SETUP,$(LU $PK)); select setup->>'innings' from game_records where id='$RF'"
t s3 1 "select set_record_setup('$RF',$SETUP,$(LU $PK)); select count(*) from game_lineups where record_id='$RF'"
t s3 2 "select set_record_setup('$RF',$SETUP,'[{\"player_id\":\"$PK\",\"side\":\"home\",\"batting_order\":1,\"position\":\"P\",\"is_starter\":true},{\"player_id\":\"$PM\",\"side\":\"home\",\"batting_order\":2,\"position\":\"C\",\"is_starter\":true}]'); select count(*) from game_lineups where record_id='$RF'"
t a3 fail "select set_record_setup('$RF',$SETUP,$(LU $PK))"
t g3 fail "select set_record_setup('$RF',$SETUP,$(LU $PK))"
t a2 fail "select set_record_setup('$RF',$SETUP,$(LU $PK))"
t s3 fail "select set_record_setup('$RF',$SETUP,$(LU $PB))"
t s3 ok "select set_record_setup('$RF',$SETUP,$(LU $PG))"
t s3 fail "select set_record_setup('$RF2',$SETUP,$(LU $PK))"
t s3 fail "select append_events('$RF',$EVS); select set_record_setup('$RF',$SETUP,$(LU $PK))"
t a3 ok "select take_over_record('$RF'); select set_record_setup('$RF',$SETUP,$(LU $PK))"
# 上一步：只有記分員，刪掉指定序號以後的事件
t s3 fail "select append_events('$RF',$EVS); select undo_events('$RF',2)"
t s3 2 "select append_events('$RF',$EVS); select undo_events('$RF',3)"
t s3 1 "select append_events('$RF',$EVS); select undo_events('$RF',3); select undo_events('$RF',2); select count(*) from game_events where record_id='$RF'"
t s3 fail "select append_events('$RF',$EVS); select undo_events('$RF',1)"
t a3 fail "$(as s3); select append_events('$RF',$EVS); $(as a3); select undo_events('$RF',1)"
t g3 fail "select undo_events('$RF',1)"
t s3 fail "select undo_events('$RF2',1)"
t s3 fail "select undo_events('$RF',0)"

# 首頁比分卡：一般成員讀得到進行中的比賽、記錄設定與記分事件，但不能改
t g3 'live|7|3' "$(as s3); select set_record_setup('$RF',$SETUP,$(LU $PK)); select append_events('$RF',$EVS); $(su_ "update public.games set status='live' where id='$GF'"); $(as g3); select g.status||'|'||(r.setup->>'innings')||'|'||(select count(*) from game_events e where e.record_id=r.id) from games g join game_records r on r.game_id=g.id where g.id='$GF' and r.id='$RF'"
t g3 fail "select append_events('$RF',$EVS)"
t g3 0 "$(as s3); select append_events('$RF',$EVS); set local role anon; select count(*) from game_events"

# 名單：教練可改背號與守位、讓球員離隊
T3=40000000-0000-0000-0000-000000000003
t s3 "12|SS" "select update_roster_entry('$T3','$PK',12,'SS'); select jersey_number||'|'||position from roster_memberships where team_id='$T3' and player_id='$PK' and end_date is null"
t s3 fail "select update_roster_entry('$T3','$PK',1000,'SS')"
t g3 fail "select update_roster_entry('$T3','$PK',12,'SS')"
t a2 fail "select update_roster_entry('$T3','$PK',12,'SS')"
t s3 fail "select update_roster_entry('$T3','$PB',12,'SS')"
t a3 0 "select end_roster_entry('$T3','$PK'); select count(*) from effective_rosters where team_id='$T3' and player_id='$PK'"
t a2 fail "select end_roster_entry('$T3','$PK')"

echo "scoring: $pass passed, $fail failed"; [[ $fail == 0 ]]
