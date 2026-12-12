-- 正式 Supabase 结构核对：仅读取系统目录，不读取客户业务数据，不修改数据库。
-- 请确认 SQL Editor 当前项目是正式项目；分别运行下面两个查询并导出结果。
-- 第一个查询若提示 schema_migrations 不存在，请记录错误并继续运行第二个查询。

-- 查询 1：Supabase 已登记的迁移历史（手工执行过的 SQL 不一定登记在这里）。
select version, name
from supabase_migrations.schema_migrations
order by version;

-- 查询 2：public 业务结构、约束、权限策略、函数和触发器。
-- 导出前请检查函数定义中是否有不应共享的硬编码信息。
with objects as (
  select 'table'::text as category, c.relname::text as object_name,
    jsonb_build_object('kind', c.relkind, 'rls_enabled', c.relrowsecurity,
      'rls_forced', c.relforcerowsecurity) as details
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')

  union all
  select 'column', table_name || '.' || column_name,
    jsonb_build_object('type', data_type, 'udt_name', udt_name,
      'nullable', is_nullable, 'default', column_default, 'position', ordinal_position)
  from information_schema.columns
  where table_schema = 'public'

  union all
  select 'constraint', c.relname || '.' || con.conname,
    jsonb_build_object('type', con.contype, 'definition', pg_catalog.pg_get_constraintdef(con.oid))
  from pg_catalog.pg_constraint con
  join pg_catalog.pg_class c on c.oid = con.conrelid
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'

  union all
  select 'index', tablename || '.' || indexname,
    jsonb_build_object('definition', indexdef)
  from pg_catalog.pg_indexes
  where schemaname = 'public'

  union all
  select 'policy', tablename || '.' || policyname,
    jsonb_build_object('command', cmd, 'roles', roles, 'permissive', permissive,
      'using', qual, 'check', with_check)
  from pg_catalog.pg_policies
  where schemaname = 'public'

  union all
  select 'storage_policy', tablename || '.' || policyname,
    jsonb_build_object('command', cmd, 'roles', roles, 'permissive', permissive,
      'using', qual, 'check', with_check)
  from pg_catalog.pg_policies
  where schemaname = 'storage' and tablename = 'objects'

  union all
  select 'bucket', id,
    jsonb_build_object('public', public, 'file_size_limit', file_size_limit,
      'allowed_mime_types', allowed_mime_types)
  from storage.buckets

  union all
  select 'table_grant', c.relname || '.' || r.rolname,
    jsonb_build_object('select', pg_catalog.has_table_privilege(r.oid, c.oid, 'SELECT'),
      'insert', pg_catalog.has_table_privilege(r.oid, c.oid, 'INSERT'),
      'update', pg_catalog.has_table_privilege(r.oid, c.oid, 'UPDATE'),
      'delete', pg_catalog.has_table_privilege(r.oid, c.oid, 'DELETE'))
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  cross join pg_catalog.pg_roles r
  where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
    and r.rolname in ('anon', 'authenticated', 'service_role')

  union all
  select 'enum', t.typname,
    jsonb_build_object('values', jsonb_agg(e.enumlabel order by e.enumsortorder))
  from pg_catalog.pg_type t
  join pg_catalog.pg_namespace n on n.oid = t.typnamespace
  join pg_catalog.pg_enum e on e.enumtypid = t.oid
  where n.nspname = 'public'
  group by t.oid, t.typname

  union all
  select 'function', p.proname || '(' || pg_catalog.pg_get_function_identity_arguments(p.oid) || ')',
    jsonb_build_object('definition', pg_catalog.pg_get_functiondef(p.oid),
      'security_definer', p.prosecdef, 'acl', p.proacl)
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind in ('f', 'p')

  union all
  select 'trigger', c.relname || '.' || t.tgname,
    jsonb_build_object('definition', pg_catalog.pg_get_triggerdef(t.oid), 'enabled', t.tgenabled)
  from pg_catalog.pg_trigger t
  join pg_catalog.pg_class c on c.oid = t.tgrelid
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and not t.tgisinternal
)
select category, object_name, details
from objects
order by category, object_name;
