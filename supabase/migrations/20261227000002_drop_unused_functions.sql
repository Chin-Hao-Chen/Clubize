-- 移除 App 已不使用的舊函式：
--   set_check_in：改用 save_roll 一次儲存整隊點名
--   mark_announcements_seen：改用通知的已讀與公告的「我已讀」
--   request_child_link：改用 request_player_link 與 create_my_player
--   save_announcement 的六個、七個參數版本：只留有「需要確認已讀」的版本
drop function public.set_check_in(uuid, uuid, boolean);
drop function public.mark_announcements_seen(uuid);
drop function public.request_child_link(uuid, uuid, text, text, text);
drop function public.save_announcement(uuid, uuid, text, text, boolean, uuid[]);
drop function public.save_announcement(uuid, uuid, text, text, boolean, uuid[], text);
