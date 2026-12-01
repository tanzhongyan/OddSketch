create or replace function admin_audit_reject_change() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'admin_audit is append-only';
  end if;
  if old.at > now() - interval '365 days' then
    raise exception 'admin_audit rows are kept for 365 days';
  end if;
  return old;
end;
$$;
--> statement-breakpoint
create trigger admin_audit_append_only
before update or delete on admin_audit
for each row execute function admin_audit_reject_change();
