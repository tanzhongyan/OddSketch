-- Custom SQL migration file, put your code below! --
create trigger points_ledger_no_truncate
before truncate on points_ledger
for each statement execute function points_ledger_reject_change();
--> statement-breakpoint
create or replace function admin_audit_reject_truncate() returns trigger
language plpgsql as $$
begin
  raise exception 'admin_audit is append-only';
end;
$$;
--> statement-breakpoint
create trigger admin_audit_no_truncate
before truncate on admin_audit
for each statement execute function admin_audit_reject_truncate();
--> statement-breakpoint
create trigger power_up_ledger_no_truncate
before truncate on power_up_ledger
for each statement execute function power_up_ledger_reject_change();
