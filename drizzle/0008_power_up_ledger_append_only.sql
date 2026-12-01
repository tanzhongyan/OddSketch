create or replace function power_up_ledger_reject_change() returns trigger
language plpgsql as $$
begin
  raise exception 'power_up_ledger is append-only';
end;
$$;
--> statement-breakpoint
create trigger power_up_ledger_append_only
before update or delete on power_up_ledger
for each row execute function power_up_ledger_reject_change();
