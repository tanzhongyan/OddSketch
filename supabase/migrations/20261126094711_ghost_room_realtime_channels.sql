-- Ghost Rooms realtime access (decisions S14, A3, A8).
--
-- Rooms use private Realtime channels: clients join with `config: { private: true }`, and these
-- policies decide who may read or send on a topic. Any signed-in user may join, including
-- anonymous guests, because Supabase gives them the authenticated role. Only two topic shapes are
-- allowed: the public room list `lobby`, and `room:<CODE>` with a 4-letter upper-case code.
--
-- The room code is the only secret for a private room, so there is no membership check. Adding one
-- needs a rooms table, which does not exist yet.
--
-- Row level security is already on for realtime.messages; enabling it again fails (42501), so this
-- migration only adds policies.

create policy "signed-in users read ghost room channels"
on realtime.messages
for select
to authenticated
using (
  realtime.messages.extension in ('broadcast', 'presence')
  and (
    (select realtime.topic()) = 'lobby'
    or (select realtime.topic()) ~ '^room:[A-Z]{4}$'
  )
);

create policy "signed-in users send on ghost room channels"
on realtime.messages
for insert
to authenticated
with check (
  realtime.messages.extension in ('broadcast', 'presence')
  and (
    (select realtime.topic()) = 'lobby'
    or (select realtime.topic()) ~ '^room:[A-Z]{4}$'
  )
);
