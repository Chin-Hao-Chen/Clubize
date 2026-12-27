# 通知鈴鐺：誰收到、誰收不到、本人不收、只能讀與標自己的
source "$(dirname "$0")/lib.sh"
NOW="now()+interval '1 day'"
FIRE="set constraints all immediate"   # 延後的觸發器在測試裡提前執行（測試最後會回滾）
N() { echo "select count(*) from notifications where kind='$1'"; }
# x 加入 C3 當球員，但不在任何球隊名單上
XIN="$(su_ "insert into club_members (club_id,user_id,role) values ('$C3','$X','member')")"
ANN_ALL="select save_announcement(null,'$C3','Hi','B',false,array[]::uuid[],null,false)"
ANN_T3="select save_announcement(null,'$C3','Hi','B',false,array['$T3']::uuid[],null,false)"

# 新公告：全俱樂部
t g3 1 "$(as s3); $ANN_ALL; $FIRE; $(as g3); $(N announcement)"
t a3 1 "$(as s3); $ANN_ALL; $FIRE; $(as a3); $(N announcement)"
t s3 0 "$ANN_ALL; $FIRE; $(N announcement)"
t x  1 "$XIN; $(as s3); $ANN_ALL; $FIRE; $(as x); $(N announcement)"
t a2 0 "$(as s3); $ANN_ALL; $FIRE; $(as a2); $(N announcement)"
t g3 'Hi' "$(as s3); $ANN_ALL; $FIRE; $(as g3); select data->>'title' from notifications"
t g3 "$C3" "$(as s3); $ANN_ALL; $FIRE; $(as g3); select club_id from notifications"
# 指定球隊：家長（小孩在隊上）與教練收到，不在隊上的成員收不到
t g3 1 "$(as s3); $ANN_T3; $FIRE; $(as g3); $(N announcement)"
t a3 1 "$(as s3); $ANN_T3; $FIRE; $(as a3); $(N announcement)"
t x  0 "$XIN; $(as s3); $ANN_T3; $FIRE; $(as x); $(N announcement)"
# 修改公告不再通知
t g3 1 "$(as s3); select save_announcement((select save_announcement(null,'$C3','Hi','B',false,array[]::uuid[],null,false)),'$C3','Hi2','B',false,array[]::uuid[],null,false); $FIRE; $(as g3); $(N announcement)"
# 刪除公告：通知一起刪
t g3 0 "$(as s3); $ANN_ALL; $FIRE; delete from announcements; $(as g3); $(N announcement)"
# 全部標成已讀
t g3 0 "$(as s3); $ANN_ALL; $FIRE; $(as g3); select mark_all_notifications_read('$C3'); select count(*) from notifications where read_at is null"

# 只能讀自己的；不能直接寫入
t a3 0 "$(as s3); $ANN_ALL; $FIRE; $(as a3); select count(*) from notifications where user_id='$G3'"
t g3 fail "insert into notifications (user_id,club_id,kind) values ('$G3','$C3','announcement')"
t g3 fail "$(as s3); $ANN_ALL; $FIRE; $(as g3); update notifications set user_id='$A3'; select count(*) from notifications"
# 標已讀：自己的可以，別人的不行
t g3 0 "$(as s3); $ANN_ALL; $FIRE; $(as g3); select mark_all_notifications_read('$C3'); select count(*) from notifications where read_at is null"
t g3 0 "$(as s3); $ANN_ALL; $FIRE; $(as g3); select mark_notifications_read(array(select id from notifications)); select count(*) from notifications where read_at is null"
t a3 1 "$(as s3); $ANN_ALL; $FIRE; $(as g3); select mark_all_notifications_read('$C3'); select mark_notifications_read(array(select id from notifications)); $(as a3); select count(*) from notifications where read_at is null"
t a3 1 "$(as s3); $ANN_ALL; $FIRE; reset role; create temp table ids on commit drop as select id from notifications where user_id='$A3'; grant select on ids to authenticated; set local role authenticated; $(as g3); select mark_notifications_read(array(select id from ids)); $(as a3); select count(*) from notifications where read_at is null"
t x  fail "select mark_all_notifications_read(null)"

# 新活動：每週重複只發一則
t g3 1 "$(as s3); select create_events('$C3','practice','P',array['$T3']::uuid[],array[$NOW,$NOW+interval '7 days'],90,null,null); $FIRE; $(as g3); $(N event_new)"
t s3 0 "select create_events('$C3','practice','P',array['$T3']::uuid[],array[$NOW],90,null,null); $FIRE; $(N event_new)"
t x  0 "$XIN; $(as s3); select create_events('$C3','practice','P',array['$T3']::uuid[],array[$NOW],90,null,null); $FIRE; $(as x); $(N event_new)"
t x  1 "$XIN; $(as s3); select create_events('$C3','practice','P',array[]::uuid[],array[$NOW],90,null,null); $FIRE; $(as x); $(N event_new)"
t g3 'P|practice' "$(as s3); select create_events('$C3','practice','P',array['$T3']::uuid[],array[$NOW],90,null,null); $FIRE; $(as g3); select (data->>'title')||'|'||(data->>'kind') from notifications"
# 活動異動：改時間或標題才通知，點名不算
t g3 1 "$(as s3); select update_event('$E3','practice','New',array['$T3']::uuid[],now(),null,null,null); $FIRE; $(as g3); $(N event_changed)"
t g3 0 "$(as s3); select save_roll('$E3',array['$PK']::uuid[]); $FIRE; $(as g3); select count(*) from notifications"
t g3 1 "$(as s3); select set_event_cancelled('$E3',true); $FIRE; $(as g3); $(N event_cancelled)"
t g3 0 "$(as s3); delete from events where id='$E3'; $FIRE; $(as g3); select count(*) from notifications"

# 比賽記錄完成：該隊收到比分
t g3 '3:2' "$(as s3); select finalize_record('$R3',3,2,'[]'); $(as g3); select (data->>'home_score')||':'||(data->>'away_score') from notifications where kind='game_final'"
t a3 '1' "$(as s3); select finalize_record('$R3',3,2,'[]'); $(as a3); $(N game_final)"
t s3 0 "select finalize_record('$R3',3,2,'[]'); $(N game_final)"

# 新成員加入：通知管理員
t a1 'Outsider' "$(as x); select join_club('GKKD22'); $(as a1); select data->>'name' from notifications where kind='member_joined'"
t p1 0 "$(as x); select join_club('GKKD22'); $(as p1); $(N member_joined)"

echo "notifications: $pass passed, $fail failed"; [[ $fail == 0 ]]
