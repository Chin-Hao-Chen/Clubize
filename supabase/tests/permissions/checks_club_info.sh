# 選單的球場資訊與官方連結：只有管理員能改，成員只能看；教練可以新增球場
source "$(dirname "$0")/lib.sh"
V1="insert into venues (club_id,name,address,notes) values ('$C1','天母','台北市','停車在後門')"
V3="insert into venues (club_id,name) values ('$C3','新生')"
LK="insert into club_links (club_id,kind,url) values ('$C1','facebook','https://facebook.com/c1')"

# 球場：管理員可新增、修改、刪除，含備註
t a1 '停車在後門' "$V1; select notes from venues where name='天母'"
t a1 'B' "$V1; update venues set notes='B' where name='天母'; select notes from venues where name='天母'"
t a1 0 "$V1; delete from venues where name='天母'; select count(*) from venues where name='天母'"
t a1 fail "insert into venues (club_id,name,notes) values ('$C1','X',repeat('a',301))"
# 一般成員、別隊管理員不能新增；教練不能改管理員建的
t p1 fail "$V1"
# 教練可以新增（建活動時去客場或新球場），但修改、刪除只限管理員
t s3 '新生' "$V3; select name from venues where name='新生'"
t s3 0 "$V3; update venues set notes='x' where name='新生'; select count(*) from venues where notes='x'"
t s3 1 "$V3; delete from venues where name='新生'; select count(*) from venues where name='新生'"
t s3 fail "insert into venues (club_id,name) values ('$C1','X')"
t s3 0 "$(as a3); $V3; $(as s3); update venues set name='Y' where name='新生'; select count(*) from venues where name='Y'"
t s3 1 "$(as a3); $V3; $(as s3); delete from venues where name='新生'; select count(*) from venues where name='新生'"
t a3 ok "$V3"
t a2 fail "insert into venues (club_id,name) values ('$C1','X')"

# 官方連結：管理員可新增、修改、刪除
t a1 'https://facebook.com/c1' "$LK; select url from club_links"
t a1 'https://instagram.com/c1' "$LK; update club_links set kind='instagram', url='https://instagram.com/c1'; select url from club_links"
t a1 0 "$LK; delete from club_links; select count(*) from club_links"
t a1 'Shop' "insert into club_links (club_id,kind,label,url) values ('$C1','other','Shop','https://shop.tw'); select label from club_links"
# 格式：other 要有名稱、只收 https、類型固定
t a1 fail "insert into club_links (club_id,kind,url) values ('$C1','other','https://shop.tw')"
t a1 fail "insert into club_links (club_id,kind,label,url) values ('$C1','other','   ','https://shop.tw')"
t a1 fail "insert into club_links (club_id,kind,url) values ('$C1','facebook','http://facebook.com/c1')"
t a1 fail "insert into club_links (club_id,kind,url) values ('$C1','facebook','javascript:alert(1)')"
t a1 fail "insert into club_links (club_id,kind,url) values ('$C1','tiktok','https://tiktok.com/c1')"
t a1 fail "insert into club_links (club_id,kind,url) values ('$C1','website','https://a.tw/'||repeat('a',300))"
# 成員只能看自己俱樂部的
t p1 1 "$(as a1); $LK; $(as p1); select count(*) from club_links"
t p1 fail "$LK"
t p1 0 "$(as a1); $LK; $(as p1); update club_links set url='https://evil.tw'; select count(*) from club_links where url='https://evil.tw'"
t p1 1 "$(as a1); $LK; $(as p1); delete from club_links; select count(*) from club_links"
t s3 fail "insert into club_links (club_id,kind,url) values ('$C3','facebook','https://facebook.com/c3')"
t a2 fail "$LK"
t a2 0 "$(as a1); $LK; $(as a2); select count(*) from club_links"
t x  0 "$(as a1); $LK; $(as x); select count(*) from club_links"

echo "club info: $pass passed, $fail failed"; [[ $fail == 0 ]]
