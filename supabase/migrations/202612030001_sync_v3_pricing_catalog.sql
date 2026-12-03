-- ============================================================
-- Migration: Sync v3 Pricing Catalog (No Setup Fee + Yearly Plans + Creative Scripts)
-- Safe & idempotent: works directly on BOTH v1 (prod) and v2 (staging/test) databases.
-- ============================================================

-- 0. Ensure v2/v3 schema columns exist (safe on both v1 prod and v2 staging DBs)
alter table public.plans
  add column if not exists original_price_cents integer
  check (original_price_cents is null or original_price_cents > 0);

alter table public.plans
  add column if not exists renewal_price_cents integer
  check (renewal_price_cents is null or renewal_price_cents >= 0);

-- 1. Unpublish legacy v1 plan IDs (keep rows for historical order FK integrity)
update public.plans
set is_published = false,
    updated_at = now()
where id in (
  'pro',
  'ent',
  'presenter-5',
  'presenter-10',
  'presenter-15',
  'cinematic-6'
);

-- 2. Upsert all 16 official v3 plans (flat monthly rates with no setup fee + 6 annual 11-for-12 plans)
insert into public.plans (
  id, name_zh, name_en, tag_zh, tag_en, video_count,
  price_cents, original_price_cents, renewal_price_cents,
  is_published, sort_order
)
values
  ('trial',                '体验视频（单条）',                        'Trial Video (1 video)',                                 '首单尝鲜', 'Starter Trial', 1,   5900,   null,   null, true, 10),
  ('presenter-single',     'AI 标准版口播 · 单条按次',                'AI Standard Presenter · Single',                        '按次购买', 'Pay as you go', 1,   7500,   null,   null, true, 20),
  ('presenter-4',          'AI 标准版口播 · 4 条/月',                 'AI Standard Presenter · 4 Videos/mo',                   '月度入门', 'Monthly 4',     4,   24900,  null,   null, true, 21),
  ('presenter-8',          'AI 标准版口播 · 8 条/月',                 'AI Standard Presenter · 8 Videos/mo',                   '最受欢迎', 'Most Popular',  8,   46900,  null,   null, true, 22),
  ('presenter-12',         'AI 标准版口播 · 12 条/月',                'AI Standard Presenter · 12 Videos/mo',                  '批量优惠', 'Best Value',    12,  66900,  null,   null, true, 23),
  ('presenter-4-yearly',   'AI 标准版口播 · 年付 48 条（4条/月）',    'AI Standard Presenter · Yearly 48 (4/mo)',              '送 1 个月', '1 month free', 48,  273900, 298800, null, true, 24),
  ('presenter-8-yearly',   'AI 标准版口播 · 年付 96 条（8条/月）',    'AI Standard Presenter · Yearly 96 (8/mo)',              '最受欢迎', 'Most Popular',  96,  515900, 562800, null, true, 25),
  ('presenter-12-yearly',  'AI 标准版口播 · 年付 144 条（12条/月）',  'AI Standard Presenter · Yearly 144 (12/mo)',            '送 1 个月', '1 month free', 144, 735900, 802800, null, true, 26),
  ('cinematic-single',     'AI 电影版口播 · 单条按次',                'AI Cinematic Presenter · Single',                       '按次购买', 'Pay as you go', 1,   8900,   null,   null, true, 30),
  ('cinematic-4',          'AI 电影版口播 · 4 条/月',                 'AI Cinematic Presenter · 4 Videos/mo',                  '电影版',   'Cinematic 4',   4,   29900,  null,   null, true, 31),
  ('cinematic-8',          'AI 电影版口播 · 8 条/月',                 'AI Cinematic Presenter · 8 Videos/mo',                  '最受欢迎', 'Most Popular',  8,   56900,  null,   null, true, 32),
  ('cinematic-12',         'AI 电影版口播 · 12 条/月',                'AI Cinematic Presenter · 12 Videos/mo',                 '批量优惠', 'Best Value',    12,  81900,  null,   null, true, 33),
  ('cinematic-4-yearly',   'AI 电影版口播 · 年付 48 条（4条/月）',    'AI Cinematic Presenter · Yearly 48 (4/mo)',             '送 1 个月', '1 month free', 48,  328900, 358800, null, true, 34),
  ('cinematic-8-yearly',   'AI 电影版口播 · 年付 96 条（8条/月）',    'AI Cinematic Presenter · Yearly 96 (8/mo)',             '最受欢迎', 'Most Popular',  96,  625900, 682800, null, true, 35),
  ('cinematic-12-yearly',  'AI 电影版口播 · 年付 144 条（12条/月）',  'AI Cinematic Presenter · Yearly 144 (12/mo)',           '送 1 个月', '1 month free', 144, 900900, 982800, null, true, 36),
  ('mix-6-2',              '个人品牌混合套餐（6 标准 + 2 电影）',     'Personal Brand Hybrid Plan (6 Standard + 2 Cinematic)', '特惠推荐', 'Special Offer', 8,   49900,  null,   null, true, 40)
on conflict (id) do update
set name_zh = excluded.name_zh,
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

-- 3. Upsert all 3 official v3 add-ons (Professional Scriptwriting + Creative Scriptwriting + Extra Runtime)
insert into public.addons (id, name_zh, name_en, price_cents, is_active, sort_order)
values
  ('script',          '专业口播脚本撰写',      'Professional Scriptwriting', 2500, true, 10),
  ('creative-script', '深度原创脚本撰写',      'Creative Scriptwriting',     5000, true, 15),
  ('duration',        '单条延长时长 (+30 秒)', 'Extra runtime (+30 seconds)', 1500, true, 20)
on conflict (id) do update
set name_zh = excluded.name_zh,
    name_en = excluded.name_en,
    price_cents = excluded.price_cents,
    is_active = excluded.is_active,
    sort_order = excluded.sort_order,
    updated_at = now();
