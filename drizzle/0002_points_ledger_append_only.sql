-- Custom SQL migration file, put your code below! --
create or replace function points_ledger_reject_change() returns trigger
language plpgsql as $$
begin
  raise exception 'points_ledger is append-only';
end;
$$;
--> statement-breakpoint
create trigger points_ledger_append_only
before update or delete on points_ledger
for each row execute function points_ledger_reject_change();
