# 行事曆、點名、出席率、公告
source "$(dirname "$0")/lib.sh"
NOW="now()+interval '1 day'"

# 建立活動：教練可以一次建立多筆（每週重複），共用一個系列
t s3 2 "select array_length(create_events('$C3','practice','P',array['$T3']::uuid[],array[$NOW,$NOW+interval '7 days'],90,null,'bring gloves'),1)"
t s3 1 "select create_events('$C3','practice','P',array['$T3']::uuid[],array[$NOW,$NOW+interval '7 days'],90,null,null); select count(distinct series_id) from events where title='P' and club_id='$C3'"
t s3 1 "select create_events('$C3','practice','P',array['$T3']::uuid[],array[$NOW],null,null,null); select count(*) from events where title='P' and series_id is null"
t s3 '01:30:00' "select create_events('$C3','game','G',array['$T3']::uuid[],array[$NOW],90,null,null); select ends_at - starts_at from events where title='G'"
t s3 2 "select create_events('$C3','practice','P',array['$T3']::uuid[],array[$NOW,$NOW+interval '7 days'],null,null,null); select count(*) from event_teams et join events e on e.id=et.event_id where e.title='P'"
t g3 fail "select create_events('$C3','practice','P',array['$T3']::uuid[],array[$NOW],null,null,null)"
t a2 fail "select create_events('$C3','practice','P',array['$T3']::uuid[],array[$NOW],null,null,null)"
t s3 fail "select create_events('$C3','practice','P',array['$T2']::uuid[],array[$NOW],null,null,null)"
t s3 fail "select create_events('$C3','practice','P',array['$T3']::uuid[],array[]::timestamptz[],null,null,null)"
t s3 fail "select create_events('$C3','practice','P',array['$T3']::uuid[],(select array_agg(now()+g*interval '7 days') from generate_series(1,53) g),null,null,null)"
t s3 fail "select create_events('$C3','practice','P',array['$T3']::uuid[],array[$NOW],null,null,repeat('x',1001))"

# 修改、取消
t s3 'New|n' "select update_event('$E3','other','New',array['$T3']::uuid[],now(),now()+interval '1 hour',null,'n'); select title||'|'||notes from events where id='$E3'"
t s3 fail "select update_event('$E3','other','New',array['$T2']::uuid[],now(),null,null,null)"
t g3 fail "select update_event('$E3','other','New',array['$T3']::uuid[],now(),null,null,null)"
t s3 t "select set_event_cancelled('$E3',true); select cancelled_at is not null from events where id='$E3'"
t s3 t "select set_event_cancelled('$E3',true); select set_event_cancelled('$E3',false); select cancelled_at is null from events where id='$E3'"
t g3 fail "select set_event_cancelled('$E3',true)"
t s3 0 "delete from events where id='$E3'; select count(*) from events where id='$E3'"

# 點名：整隊名單都寫一筆，沒勾的記為未到
t s3 '2|1' "select save_roll('$E3',array['$PK']::uuid[]); select count(*)||'|'||count(*) filter (where checked_in) from attendance where event_id='$E3'"
t s3 t "select save_roll('$E3',array[]::uuid[]); select roll_taken_at is not null from events where id='$E3'"
t g3 fail "select save_roll('$E3',array['$PK']::uuid[])"
t a2 fail "select save_roll('$E3',array['$PK']::uuid[])"
t s3 fail "select save_roll('$E3',array['$PB']::uuid[])"
# 點名保留回覆
t s3 'no|true' "$(as g3); select set_rsvp('$E3','$PK','no','sick'); $(as s3); select save_roll('$E3',array['$PK']::uuid[]); select rsvp||'|'||checked_in from attendance where event_id='$E3' and player_id='$PK'"

# 出席率：只算已點名、未取消的練習
t g3 '1|1' "$(as s3); select save_roll('$E3',array['$PK']::uuid[]); $(as g3); select expected||'|'||present from player_attendance where player_id='$PK'"
t g3 '1|0' "$(as s3); select save_roll('$E3',array['$PM']::uuid[]); $(as g3); select expected||'|'||present from player_attendance where player_id='$PK'"
t g3 0 "$(as s3); select save_roll('$E3',array['$PK']::uuid[]); select set_event_cancelled('$E3',true); $(as g3); select count(*) from player_attendance where player_id='$PK'"
t g3 0 "$(as s3); select save_roll('$E3',array['$PK']::uuid[]); update events set kind='game' where id='$E3'; $(as g3); select count(*) from player_attendance where player_id='$PK'"
t x  0 "$(as s3); select save_roll('$E3',array['$PK']::uuid[]); $(as x); select count(*) from player_attendance"

# 公告：教練發布，全俱樂部成員可讀，外人讀不到
t s3 ok "select save_announcement(null,'$C3','Hi','Body',false,array[]::uuid[],null)"
t a3 1 "select save_announcement(null,'$C3','Hi','Body',true,array['$T3']::uuid[],null); select count(*) from announcement_teams"
t g3 fail "select save_announcement(null,'$C3','Hi','Body',false,array[]::uuid[],null)"
t a2 fail "select save_announcement(null,'$C3','Hi','Body',false,array[]::uuid[],null)"
t s3 fail "select save_announcement(null,'$C3','Hi','Body',false,array['$T2']::uuid[],null)"
t s3 fail "select save_announcement(null,'$C3','','Body',false,array[]::uuid[],null)"
t g3 1 "$(as s3); select save_announcement(null,'$C3','Hi','Body',false,array[]::uuid[],null); $(as g3); select count(*) from announcements"
t x  0 "$(as s3); select save_announcement(null,'$C3','Hi','Body',false,array[]::uuid[],null); $(as x); select count(*) from announcements"
t s3 'Edited|true' "with a as (select save_announcement(null,'$C3','Hi','Body',false,array[]::uuid[],null) id) select save_announcement((select id from a),'$C3','Edited','B',true,array[]::uuid[],null); select title||'|'||pinned from announcements"
t g3 fail "$(as s3); create temp table tmp as select save_announcement(null,'$C3','Hi','Body',false,array[]::uuid[],null) id; $(as g3); select save_announcement((select id from tmp),'$C3','X','B',false,array[]::uuid[],null)"
t g3 0 "$(as s3); select save_announcement(null,'$C3','Hi','Body',false,array[]::uuid[],null); $(as g3); with d as (delete from announcements returning 1) select count(*) from d"
t s3 0 "select save_announcement(null,'$C3','Hi','Body',false,array[]::uuid[],null); delete from announcements; select count(*) from announcements"
t s3 fail "insert into announcements (club_id, author_id, title, body) values ('$C3','$S3','x','y')"

# 已讀時間：只更新自己那一列
t g3 t "select mark_announcements_seen('$C3'); select announcements_seen_at is not null from club_members where club_id='$C3' and user_id='$G3'"
t g3 f "select mark_announcements_seen('$C3'); $(as s3); select announcements_seen_at is not null from club_members where club_id='$C3' and user_id='$S3'"

# 公告圖片：路徑必須是自己俱樂部的；教練可上傳，成員可讀，外人不行
t s3 "$C3/a.jpg" "select save_announcement(null,'$C3','Hi','B',false,array[]::uuid[],'$C3/a.jpg'); select image_path from announcements"
t s3 fail "select save_announcement(null,'$C3','Hi','B',false,array[]::uuid[],'$C2/a.jpg')"
t s3 fail "select save_announcement(null,'$C3','Hi','B',false,array[]::uuid[],'nope.jpg')"
t s3 ok "insert into storage.objects (bucket_id, name) values ('announcement-images','$C3/a.jpg')"
t g3 fail "insert into storage.objects (bucket_id, name) values ('announcement-images','$C3/a.jpg')"
t a2 fail "insert into storage.objects (bucket_id, name) values ('announcement-images','$C3/a.jpg')"
t s3 fail "insert into storage.objects (bucket_id, name) values ('announcement-images','junk/a.jpg')"
t g3 1 "$(su_ "insert into storage.objects (bucket_id, name) values ('announcement-images','$C3/a.jpg')"); select count(*) from storage.objects"
t x  0 "$(su_ "insert into storage.objects (bucket_id, name) values ('announcement-images','$C3/a.jpg')"); select count(*) from storage.objects"
t g3 0 "$(su_ "insert into storage.objects (bucket_id, name) values ('announcement-images','$C3/a.jpg')"); with d as (delete from storage.objects returning 1) select count(*) from d"
t s3 1 "$(su_ "insert into storage.objects (bucket_id, name) values ('announcement-images','$C3/a.jpg')"); with d as (delete from storage.objects returning 1) select count(*) from d"

# 舊版六個參數：仍可用，保留原本的圖片
t s3 "$C3/a.jpg" "with a as (select save_announcement(null,'$C3','Hi','B',false,array[]::uuid[],'$C3/a.jpg') id) select save_announcement((select id from a),'$C3','X','B',false,array[]::uuid[]); select image_path from announcements"
t g3 fail "select save_announcement(null,'$C3','Hi','B',false,array[]::uuid[])"

# 集合時間與地點：教練與管理員可以設定，必須早於開始；成員看得到
MEET="'2026-12-20 17:30+01'"
t s3 '17:30|一壘側' "select set_event_meet('$E3',$MEET,'一壘側'); select to_char(meet_at at time zone 'Europe/Zurich','HH24:MI')||'|'||meet_point from events where id='$E3'"
t a3 ok "select set_event_meet('$E3',$MEET,null)"
t g3 fail "select set_event_meet('$E3',$MEET,'x')"
t x fail "select set_event_meet('$E3',$MEET,'x')"
t s3 fail "select set_event_meet('$E3','2026-12-20 18:30+01','x')"
t s3 fail "select set_event_meet('$E3',$MEET,repeat('x',101))"
t s3 t "select set_event_meet('$E3',null,null); select meet_at is null and meet_point is null from events where id='$E3'"
t g3 '一壘側' "$(as s3); select set_event_meet('$E3',$MEET,'一壘側'); $(as g3); select meet_point from events where id='$E3'"

# 請假原因：只有本人、家長、教練與管理員看得到；一般成員透過 event_attendance 只看到出席狀態
SICK="$(as g3); select set_rsvp('$E3','$PK','no','sick')"
MEMBER="$(su_ "insert into public.club_members (club_id, user_id, role) values ('$C3','$O1','member')")"
t g3 'no|sick' "$SICK; select rsvp||'|'||reason from attendance where event_id='$E3' and player_id='$PK'"
t s3 'sick' "$SICK; $(as s3); select reason from attendance where event_id='$E3' and player_id='$PK'"
t o1 0 "$MEMBER; $SICK; $(as o1); select count(*) from attendance where event_id='$E3'"
t o1 'no|' "$MEMBER; $SICK; $(as o1); select rsvp||'|'||coalesce(reason,'') from event_attendance('$E3') where player_id='$PK'"
t s3 'no|sick' "$SICK; $(as s3); select rsvp||'|'||reason from event_attendance('$E3') where player_id='$PK'"
t a3 'sick' "$SICK; $(as a3); select reason from event_attendance('$E3') where player_id='$PK'"
t g3 'sick' "$SICK; select reason from event_attendance('$E3') where player_id='$PK'"
t x 0 "$SICK; $(as x); select count(*) from event_attendance('$E3')"

echo "calendar: $pass passed, $fail failed"; [[ $fail == 0 ]]
