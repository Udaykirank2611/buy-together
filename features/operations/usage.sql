-- Run in a read-only session that can see every object. Never return file names or user data.
select json_build_object(
  'database', pg_database_size(current_database()),
  'storage', coalesce(sum((metadata->>'size')::bigint), 0),
  'unmeasured', count(*) filter (where metadata->>'size' is null)
) from storage.objects;
