# 行事曆比賽：活動與記分用比賽一起建立、修改、取消、刪除
source "$(dirname "$0")/lib.sh"
NOW="now()+interval '1 day'"
# 新增比賽活動：俱樂部 C3 的 T3 對外部對手 TG
NEWG() { # we_are kind competition [opponent]
  echo "save_game_event(null,'$C3','$T3','${4:-$TG}','$1','$2',$3,'',$NOW,null,null,null)"
}
EV() { echo "(select id from events where title in ('vs TG','@ TG','vs T2','@ T2') order by created_at desc limit 1)"; }
GAME() { echo "(select game_id from events where id=$(EV))"; }

# 建立：活動連到比賽，主客隊正確，標題預設 vs／@ 對手
t s3 'vs TG|game' "select $(NEWG home friendly null); select title||'|'||kind from events where id=$(EV)"
t s3 "$T3|$TG|friendly" "select $(NEWG home friendly null); select home_team_id||'|'||away_team_id||'|'||kind from games where id=$(GAME)"
t s3 "$TG|$T3" "select $(NEWG away friendly null); select home_team_id||'|'||away_team_id from games where id=$(GAME)"
t s3 '@ TG' "select $(NEWG away friendly null); select title from events where id=$(EV)"
t s3 "$T3" "select $(NEWG home friendly null); select string_agg(team_id::text,',') from event_teams where event_id=$(EV)"
# 俱樂部自行登記的正式賽：不用賽季，可填賽事名稱
t s3 'official|NLB 2027|' "select $(NEWG home official "'NLB 2027'"); select kind||'|'||competition||'|'||coalesce(season_id::text,'') from games where id=$(GAME)"
t s3 'official' "select $(NEWG home official "'  '"); select kind||coalesce(competition,'') from games where id=$(GAME)"
t s3 fail "select $(NEWG home official "'$(printf 'x%.0s' {1..61})'")"
# 自訂標題保留
t s3 'Derby' "select save_game_event(null,'$C3','$T3','$TG','home','friendly',null,'Derby',$NOW,null,null,null); select title from events where game_id is not null order by created_at desc limit 1"
# 權限與檢查
t g3 fail "select $(NEWG home friendly null)"
t a2 fail "select $(NEWG home friendly null)"
t s3 fail "select save_game_event(null,'$C3','$T2','$TG','home','friendly',null,'',$NOW,null,null,null)"
t s3 fail "select save_game_event(null,'$C3','$T3','$T3','home','friendly',null,'',$NOW,null,null,null)"
t s3 fail "select $(NEWG middle friendly null)"
t s3 fail "select $(NEWG home league null)"
# 同一天同兩隊已有比賽（例如對方先建）：直接連到那一場，不重複
t s3 1 "select $(NEWG home friendly null); select $(NEWG away friendly null); select count(distinct game_id) from events where game_id is not null and title in ('vs TG','@ TG')"
t s3 2 "select $(NEWG home friendly null); select $(NEWG home official null); select count(distinct game_id) from events where game_id is not null and title='vs TG'"

# 修改：還沒開始的比賽跟著改
t s3 "$TG|$T3|official|Cup" "select $(NEWG home friendly null); select save_game_event($(EV),'$C3','$T3','$TG','away','official','Cup','',$NOW,null,null,null); select home_team_id||'|'||away_team_id||'|'||kind||'|'||competition from games where id=$(GAME)"
t s3 t "select $(NEWG home friendly null); select save_game_event($(EV),'$C3','$T3','$TG','home','friendly',null,'',now()+interval '3 days',null,null,null); select (select starts_at from games where id=$(GAME)) = (select starts_at from events where id=$(EV))"
t s3 '@ TG' "select $(NEWG home friendly null); select save_game_event($(EV),'$C3','$T3','$TG','away','friendly',null,'',$NOW,null,null,null); select title from events where id=$(EV)"
t g3 fail "$(as s3); select $(NEWG home friendly null); $(as g3); select save_game_event($(EV),'$C3','$T3','$TG','away','friendly',null,'',$NOW,null,null,null)"
# 已經開始記分：只能改時間
t s3 t "select $(NEWG home friendly null); select start_record($(GAME),'$T3'); select save_game_event($(EV),'$C3','$T3','$TG','home','friendly',null,'',now()+interval '2 days',null,null,null); select (select starts_at from games where id=$(GAME)) = (select starts_at from events where id=$(EV))"
t s3 fail "select $(NEWG home friendly null); select start_record($(GAME),'$T3'); select save_game_event($(EV),'$C3','$T3','$TG','away','friendly',null,'',$NOW,null,null,null)"
t s3 fail "select $(NEWG home friendly null); select start_record($(GAME),'$T3'); select save_game_event($(EV),'$C3','$T3','$TG','home','official',null,'',$NOW,null,null,null)"
# 以前建立、沒連比賽的比賽活動：編輯時補建
t s3 "$T3|$TG" "select create_events('$C3','game','Old',array['$T3']::uuid[],array[$NOW],null,null,null); select save_game_event((select id from events where title='Old'),'$C3','$T3','$TG','home','friendly',null,'Old',$NOW,null,null,null); select home_team_id||'|'||away_team_id from games where id=(select game_id from events where title='Old')"
# 練習活動不能拿來存比賽、連了比賽的活動不能改成練習
t s3 fail "select save_game_event('$E3','$C3','$T3','$TG','home','friendly',null,'',$NOW,null,null,null)"
t s3 fail "select $(NEWG home friendly null); select update_event($(EV),'practice','P',array['$T3']::uuid[],now(),null,null,null)"
t s3 ok "select $(NEWG home friendly null); select update_event($(EV),'game','Renamed',array['$T3']::uuid[],now(),null,null,null)"

# 取消與恢復：還沒開始的比賽跟著取消、恢復
t s3 cancelled "select $(NEWG home friendly null); select set_event_cancelled($(EV),true); select status from games where id=$(GAME)"
t s3 scheduled "select $(NEWG home friendly null); select set_event_cancelled($(EV),true); select set_event_cancelled($(EV),false); select status from games where id=$(GAME)"
t s3 live "select $(NEWG home friendly null); select start_record($(GAME),'$T3'); select set_event_cancelled($(EV),true); select status from games where id=$(GAME)"
# 取消後還沒記分的比賽仍可修改對手與主客
t s3 "$TG|$T3" "select $(NEWG home friendly null); select set_event_cancelled($(EV),true); select save_game_event($(EV),'$C3','$T3','$TG','away','friendly',null,'',$NOW,null,null,null); select home_team_id||'|'||away_team_id from games where id=$(GAME)"
# 取消後同一天再建：建一場新的，不會連到已取消的那場
t s3 2 "select $(NEWG home friendly null); select set_event_cancelled($(EV),true); select $(NEWG home friendly null); select count(distinct game_id) from events where title='vs TG'"

# 刪除活動：還沒開始的比賽一起刪；已開始或其他活動還連著就保留
t s3 0 "select $(NEWG home friendly null); create temp table g on commit drop as select $(GAME) id; delete from events where id=$(EV); select count(*) from games where id=(select id from g)"
t s3 1 "select $(NEWG home friendly null); select start_record($(GAME),'$T3'); create temp table g on commit drop as select $(GAME) id; delete from events where id=$(EV); select count(*) from games where id=(select id from g)"
t s3 1 "select $(NEWG home friendly null); select $(NEWG away friendly null); create temp table g on commit drop as select $(GAME) id; delete from events where id=$(EV); select count(*) from games where id=(select id from g)"

# 正式記錄：俱樂部自行登記的正式賽比照友誼賽，由俱樂部選定
t s3 approved "select $(NEWG home official null); select r from start_record($(GAME),'$T3') r; select finalize_record((select id from game_records where game_id=$(GAME)),3,1,'[]'); select choose_official_record($(GAME),(select id from game_records where game_id=$(GAME))); select review from games where id=$(GAME)"
# 聯盟官方賽仍只有主辦方能選
t s3 fail "select choose_official_record('$GM','$R3')"
# 聯盟官方賽照舊要賽季與報名
t s3 fail "select find_or_create_game('$T3','$T2',now(),'official','$S1',null)"
# 數據檢視表帶賽事名稱
t s3 'NLB' "select $(NEWG home official "'NLB'"); select r from start_record($(GAME),'$T3') r; select set_record_setup((select id from game_records where game_id=$(GAME)),'{}','[{\"player_id\":\"$PK\",\"side\":\"home\",\"batting_order\":1,\"position\":\"P\",\"is_starter\":true}]'); select finalize_record((select id from game_records where game_id=$(GAME)),3,1,'[{\"player_id\":\"$PK\",\"batting\":{\"h\":1}}]'); select choose_official_record($(GAME),(select id from game_records where game_id=$(GAME))); select competition from player_season_stats where player_id='$PK' and stat='batting.h'"

echo "calendar games: $pass passed, $fail failed"; [[ $fail == 0 ]]
