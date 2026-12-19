# 共享資料（一）：俱樂部、球隊、球員、轉隊、認領、合併
source "$(dirname "$0")/lib.sh"

# 讀取：俱樂部、球隊、球員姓名、名單對所有登入者公開；成員名單只給成員
t x  1 "select count(*) from clubs where id='$C3'"
t x  0 "select count(*) from club_members where club_id='$C3'"
t x  1 "select count(*) from players where id='$PK'"
t x  1 "select count(*) from teams where id='$T3'"
t x  1 "select count(*) from roster_memberships where player_id='$PK'"
# 私人資料只給所屬俱樂部的管理員與教練
t a3 1 "select count(*) from player_private where player_id='$PK'"
t s3 1 "select count(*) from player_private where player_id='$PK'"
t g3 0 "select count(*) from player_private where player_id='$PK'"
t a2 0 "select count(*) from player_private where player_id='$PK'"
t x  0 "select count(*) from player_private where player_id='$PK'"
t o1 0 "select count(*) from player_private"
t a3 0 "with u as (update player_private set phone='x' where player_id='$PB' returning 1) select count(*) from u"
t a3 1 "with u as (update player_private set phone='x' where player_id='$PK' returning 1) select count(*) from u"
# 家長關係
t g3 1 "select count(*) from player_guardians where user_id=auth.uid()"
t a2 0 "select count(*) from player_guardians"
# 轉隊尚未生效：原俱樂部看得到、新俱樂部看不到
t a3 1 "select count(*) from player_private where player_id='$PM'"
t a2 0 "select count(*) from player_private where player_id='$PM'"
# 原俱樂部 14 天沒回應：查詢當下就視為生效（不需要排程）
t a2 1 "$(su_ "update transfer_requests set created_at=now()-interval '15 days' where id='$QM'"); select count(*) from player_private where player_id='$PM'"
t a3 0 "$(su_ "update transfer_requests set created_at=now()-interval '15 days' where id='$QM'"); select count(*) from player_private where player_id='$PM'"
t a2 1 "select count(*) from transfer_requests where id='$QM'"
t x  0 "select count(*) from transfer_requests"
# 職員與職稱
t a1 staff "select set_member_role('$C1','$P1','staff'); select role from club_members where user_id='$P1'"
t a1 ok "select create_invite('$C1','staff')"
t a3 "Head coach" "select set_member_title('$C3','$S3','Head coach'); select title from club_members where user_id='$S3'"
t a3 fail "select set_member_title('$C3','$S3',repeat('a',41))"
t s3 fail "select set_member_title('$C3','$S3','Boss')"
t s3 fail "select set_member_role('$C3','$G3','admin')"
# 建立球隊
t s3 ok "select create_team('$C3','U12','U12','#C0392B')"
t a3 ok "select create_team('$C3','U14',null,null)"
t g3 fail "select create_team('$C3','U12',null,null)"
t a2 fail "select create_team('$C3','U12',null,null)"
t a3 fail "insert into teams (club_id, name) values ('$C3','Direct')"
# 新增球員
t s3 1 "select add_player('$T3','New','Kid',2015,'R','R',12); select count(*) from players where first_name='New'"
t a2 fail "select add_player('$T3','New','Kid',null,null,null,null)"
t g3 fail "select add_player('$T3','New','Kid',null,null,null,null)"
t a3 fail "select add_player('$T3','','Kid',null,null,null,null)"
# 球員資料：管理的俱樂部可以改，其他人不行；名單不能直接改
t a3 1 "with u as (update players set first_name='Z' where id='$PK' returning 1) select count(*) from u"
t a2 0 "with u as (update players set first_name='Z' where id='$PK' returning 1) select count(*) from u"
t o1 0 "with u as (update players set first_name='Z' where id='$PK' returning 1) select count(*) from u"
t a3 0 "with u as (update roster_memberships set end_date=current_date where player_id='$PK' returning 1) select count(*) from u"
t a3 fail "insert into roster_memberships (player_id, team_id) values ('$PB','$T3')"
# 把現有球員加進名單：他人現役球員要送轉隊申請，自由球員直接加入
t a2 pending "select add_existing_player('$T2','$PK',9)"
t a2 1 "select add_existing_player('$T2','$PK',9); select count(*) from roster_memberships where player_id='$PK' and end_date is null"
t a2 added "select add_existing_player('$T2','$PF',5)"
t a3 fail "select add_existing_player('$T2','$PF',5)"
# 審核轉隊
t a3 $C2 "select decide_transfer('$QM', true); select t.club_id from roster_memberships r join teams t on t.id=r.team_id where r.player_id='$PM' and r.end_date is null"
t a3 rejected "select decide_transfer('$QM', false); select status from transfer_requests where id='$QM'"
t a2 fail "select decide_transfer('$QM', true)"
t a2 approved "$(su_ "update transfer_requests set created_at=now()-interval '15 days' where id='$QM'"); select decide_transfer('$QM', true); select status from transfer_requests where id='$QM'"
t g3 fail "select decide_transfer('$QM', true)"
# 訪客俱樂部：建立者的教練可以管理，其他俱樂部不行
t a3 guest "select set_config('t.g', create_guest_club('Visitors','$C3')::text, true); select status from clubs where id=current_setting('t.g')::uuid"
t a2 fail "select create_guest_club('Visitors','$C3')"
t g3 fail "select create_guest_club('Visitors','$C3')"
t s3 ok "select add_player('$TG','Opp','One',null,null,null,3)"
t a2 fail "select add_player('$TG','Opp','One',null,null,null,3)"
t a3 1 "select count(*) from club_claim_codes where club_id='$G1'"
t a2 0 "select count(*) from club_claim_codes where club_id='$G1'"
# 認領：對方用認領碼申請，建立者的管理員核可後，管理權轉給對方
t x  ok "select request_claim('claqm2')"
t x  fail "select request_claim('NOPE22')"
t a2 fail "$(su_ "update clubs set claim_requested_by='$X' where id='$G1'"); select approve_claim('$G1')"
t s3 fail "$(su_ "update clubs set claim_requested_by='$X' where id='$G1'"); select approve_claim('$G1')"
t a3 admin "$(su_ "update clubs set claim_requested_by='$X' where id='$G1'"); select approve_claim('$G1'); $(as x); select role from club_members where club_id='$G1' and user_id='$X'"
t a3 fail "$(su_ "update clubs set claim_requested_by='$X' where id='$G1'"); select approve_claim('$G1'); select add_player('$TG','Opp','Two',null,null,null,4)"
t a3 0 "$(su_ "update clubs set claim_requested_by='$X' where id='$G1'"); select approve_claim('$G1'); select count(*) from player_private where player_id='$PG'"
t a3 fail "select approve_claim('$G1')"   # 還沒有人申請
# 同一人兩筆資料：同一俱樂部管理的直接合併；跨俱樂部要對方同意
t a3 $PK "select request_player_merge('$PK','$PG'); select merged_into from players where id='$PG'"
t a3 1 "select request_player_merge('$PK','$PG'); select count(*) from roster_memberships where player_id='$PK' and end_date is null and team_id='$TG'"
t a3 pending "select request_player_merge('$PK','$PB')"
t a2 $PK "$(as a3); select request_player_merge('$PK','$PB'); $(as a2); select approve_player_merge((select id from player_merge_requests where drop_player='$PB')); select merged_into from players where id='$PB'"
t a3 fail "$(as a3); select request_player_merge('$PK','$PB'); select approve_player_merge((select id from player_merge_requests where drop_player='$PB'))"
t x  fail "select request_player_merge('$PK','$PG')"
# 聯賽主辦方不能改俱樂部資料
t o1 0 "with u as (update clubs set name='hack' where id='$C3' returning 1) select count(*) from u"
t o1 fail "select create_team('$C3','x',null,null)"

# 審查修正：逾期未處理的轉隊不能讓第三個俱樂部直接搶人；同一時間只能有一筆待審轉隊
t a1 fail "$(su_ "update transfer_requests set created_at=now()-interval '15 days' where id='$QM'"); select add_existing_player('$T1','$PM',5)"
t a1 0 "$(su_ "update transfer_requests set created_at=now()-interval '15 days' where id='$QM'"); select count(*) from player_private where player_id='$PM'"
t a1 fail "select add_existing_player('$T1','$PM',5)"
# 已不擁有球員的俱樂部不能再核可其他轉隊
t a3 fail "$(as a2); select add_existing_player('$T2','$PK',9); $(as a1); select add_existing_player('$T1','$PK',9)"
t a3 1 "$(as a2); select add_existing_player('$T2','$PK',9); $(as a3); select decide_transfer((select id from transfer_requests where player_id='$PK'), true); select count(*) from roster_memberships where player_id='$PK' and end_date is null"
# 逾期自動生效時，名單也要跟著變（查詢當下）
t x  $T2 "$(su_ "update transfer_requests set created_at=now()-interval '15 days' where id='$QM'"); select team_id from effective_rosters where player_id='$PM'"
t x  $T3 "select team_id from effective_rosters where player_id='$PM'"
# 認領後，原俱樂部借給訪客隊的球員要退出，對方看不到他的私人資料
t a3 0 "select add_existing_player('$TG','$PK',1); $(as x); select request_claim('CLAQM2'); $(as a3); select approve_claim('$G1'); $(as x); select count(*) from player_private where player_id='$PK'"
t a3 1 "select add_existing_player('$TG','$PK',1); $(as x); select request_claim('CLAQM2'); $(as a3); select approve_claim('$G1'); select count(*) from roster_memberships where player_id='$PG' and end_date is null"

echo "people: pass=$pass fail=$fail"; [[ $fail == 0 ]]
