-- Read-only hosted audit. Returns metadata without account or order records.
begin read only;
select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies where schemaname in ('public','storage')
order by schemaname, tablename, policyname;

select n.nspname as schema, c.relname as relation, c.relrowsecurity as rls,
  has_table_privilege('anon', c.oid, 'SELECT') as anon_select,
  has_table_privilege('anon', c.oid, 'INSERT,UPDATE,DELETE') as anon_write,
  has_table_privilege('authenticated', c.oid, 'SELECT') as authenticated_select,
  has_table_privilege('authenticated', c.oid, 'INSERT,UPDATE,DELETE') as authenticated_write
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('public','storage') and c.relkind in ('r','p','v','m')
order by schema, relation;

select id, public, file_size_limit, allowed_mime_types from storage.buckets order by id;

select p.oid::regprocedure as routine, p.prosecdef as security_definer,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_exec
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and (p.prosecdef or p.proname like 'cd_%')
order by routine;
rollback;
