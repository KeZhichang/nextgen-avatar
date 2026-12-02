-- Sync NextGen Avatar v2 pricing catalog with client marketing site (commit fe04c62)
-- Safe & idempotent: keeps legacy plan rows (pro/ent/presenter-5/10/15/cinematic-6) unpublished
-- so existing historical orders keep valid foreign keys.

alter table public.plans
  add column if not exists renewal_price_cents integer
  check (renewal_price_cents is null or renewal_price_cents >= 0);

insert into public.plans (
  id, name_zh, name_en, tag_zh, tag_en, video_count, price_cents, original_price_cents, renewal_price_cents, is_published, sort_order
) values
  ('trial',            '体验视频（单条）',                   'Trial Video (1 video)',                                 '首单尝鲜', 'Starter Trial', 1,  3900,  null, null,  true, 1),
  ('presenter-single', 'AI 标准版口播 · 单条按次',            'AI Standard Presenter · Single',                        '按次购买', 'Pay as you go', 1,  6900,  null, null,  true, 2),
  ('presenter-4',      'AI 标准版口播 · 4 条套餐',            'AI Standard Presenter · 4 Videos',                      '月度入门', 'Monthly 4',     4,  34900, null, 24900, true, 3),
  ('presenter-8',      'AI 标准版口播 · 8 条套餐',            'AI Standard Presenter · 8 Videos',                      '最受欢迎', 'Most Popular',  8,  56900, null, 46900, true, 4),
  ('presenter-12',     'AI 标准版口播 · 12 条套餐',           'AI Standard Presenter · 12 Videos',                     '批量优惠', 'Best Value',    12, 76900, null, 66900, true, 5),
  ('cinematic-single', 'AI 电影版口播 · 单条按次',            'AI Cinematic Presenter · Single',                       '按次购买', 'Pay as you go', 1,  7900,  null, null,  true, 6),
  ('cinematic-4',      'AI 电影版口播 · 4 条套餐',            'AI Cinematic Presenter · 4 Videos',                     '电影版',   'Cinematic 4',   4,  39900, null, 29900, true, 7),
  ('cinematic-8',      'AI 电影版口播 · 8 条套餐',            'AI Cinematic Presenter · 8 Videos',                     '最受欢迎', 'Most Popular',  8,  66900, null, 56900, true, 8),
  ('cinematic-12',     'AI 电影版口播 · 12 条套餐',           'AI Cinematic Presenter · 12 Videos',                    '批量优惠', 'Best Value',    12, 91900, null, 81900, true, 9),
  ('mix-6-2',          '个人品牌混合套餐（6 标准 + 2 电影）',   'Personal Brand Hybrid Plan (6 Standard + 2 Cinematic)', '特惠推荐', 'Special Offer', 8,  49900, null, null,  true, 10)
on conflict (id) do update set
  name_zh = excluded.name_zh,
  name_en = excluded.name_en,
  tag_zh = excluded.tag_zh,
  tag_en = excluded.tag_en,
  video_count = excluded.video_count,
  price_cents = excluded.price_cents,
  original_price_cents = excluded.original_price_cents,
  renewal_price_cents = excluded.renewal_price_cents,
  is_published = excluded.is_published,
  sort_order = excluded.sort_order,
  updated_at = now();

update public.plans
set is_published = false, updated_at = now()
where id in ('pro', 'ent', 'presenter-5', 'presenter-10', 'presenter-15', 'cinematic-6');

insert into public.addons (
  id, name_zh, name_en, price_cents, is_active, sort_order
) values
  ('script',   '专业口播脚本撰写',      'Professional scriptwriting',  2500, true, 1),
  ('duration', '单条延长时长 (+30 秒)', 'Extra runtime (+30 seconds)', 1500, true, 2)
on conflict (id) do update set
  name_zh = excluded.name_zh,
  name_en = excluded.name_en,
  price_cents = excluded.price_cents,
  is_active = excluded.is_active,
  sort_order = excluded.sort_order,
  updated_at = now();
