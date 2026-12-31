-- =====================================================================
-- BLUFF! 3D — Supabase Free Tier Server-Authoritative Schema & RPCs
-- Run this SQL inside the Supabase SQL Editor to enable live online
-- multiplayer with strict zero-cheat RLS protection.
-- =====================================================================

create extension if not exists "pgcrypto";

-- 1. PROFILES
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (char_length(username) between 2 and 24),
  avatar_key text not null default 'ace',
  coins int not null default 1200 check (coins >= 0),
  trophies int not null default 100 check (trophies >= 0),
  created_at timestamptz not null default now()
);

-- 2. ROOMS
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(code) = 6),
  host_id uuid not null references auth.users (id) on delete cascade,
  mode text not null check (mode in ('classic', 'bold4', 'turbo', 'contest', 'friends')),
  max_players int not null check (max_players between 2 and 6),
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'finished')),
  created_at timestamptz not null default now()
);

-- 3. ROOM PLAYERS
create table if not exists public.room_players (
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  seat_index int not null check (seat_index between 0 and 5),
  is_bot bool not null default false,
  bot_profile text,
  display_name text not null,
  avatar_key text not null default 'ace',
  ready bool not null default true,
  joined_at timestamptz not null default now(),
  primary key (room_id, seat_index)
);

-- 4. MATCHES (Public state only — ZERO hidden card faces!)
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  phase text not null check (phase in ('playing', 'challenge_window', 'challenge_reveal', 'gameover')),
  required_rank_idx int not null default 0 check (required_rank_idx between 0 and 12),
  turn_seat int not null default 0 check (turn_seat between 0 and 5),
  pile_count int not null default 0 check (pile_count between 0 and 52),
  player_counts jsonb not null default '[]'::jsonb,
  last_play_public jsonb,
  challenge_deadline timestamptz,
  winner_seat int,
  updated_at timestamptz not null default now()
);

-- 5. MATCH SECRETS (LOCKED DOWN — ZERO CLIENT ACCESS!)
create table if not exists public.match_secrets (
  match_id uuid primary key references public.matches (id) on delete cascade,
  hands_json jsonb not null,
  pile_cards jsonb not null default '[]'::jsonb,
  last_play_cards jsonb not null default '[]'::jsonb
);

-- 6. MATCH EVENTS (Public audit & realtime feed)
create table if not exists public.match_events (
  id bigserial primary key,
  match_id uuid not null references public.matches (id) on delete cascade,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- =====================================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.room_players enable row level security;
alter table public.matches enable row level security;
alter table public.match_secrets enable row level security;
alter table public.match_events enable row level security;

-- Profiles: public read, self write
drop policy if exists "profiles_select_all" on public.profiles;
create policy "profiles_select_all" on public.profiles for select using (true);
drop policy if exists "profiles_insert_self" on public.profiles;
create policy "profiles_insert_self" on public.profiles for insert with check (auth.uid() = id);
drop policy if exists "profiles_update_self" on public.profiles;
create policy "profiles_update_self" on public.profiles for update using (auth.uid() = id);

-- Rooms & Room Players: readable by authenticated users
drop policy if exists "rooms_select_auth" on public.rooms;
create policy "rooms_select_auth" on public.rooms for select using (auth.role() = 'authenticated');
drop policy if exists "room_players_select_auth" on public.room_players;
create policy "room_players_select_auth" on public.room_players for select using (auth.role() = 'authenticated');

-- Matches & Events: readable only by participants in the room
drop policy if exists "matches_select_participant" on public.matches;
create policy "matches_select_participant" on public.matches for select using (
  exists (
    select 1 from public.room_players rp
    where rp.room_id = matches.room_id and rp.user_id = auth.uid()
  )
);
drop policy if exists "events_select_participant" on public.match_events;
create policy "events_select_participant" on public.match_events for select using (
  exists (
    select 1 from public.matches m
    join public.room_players rp on rp.room_id = m.room_id
    where m.id = match_events.match_id and rp.user_id = auth.uid()
  )
);

-- Explicit SQL privileges (required when default privileges are restricted)
grant usage on schema public to anon, authenticated;

grant select on table public.profiles to anon, authenticated;
grant insert, update on table public.profiles to authenticated;

grant select on table public.rooms to authenticated;
grant select on table public.room_players to authenticated;
grant select on table public.matches to authenticated;
grant select on table public.match_events to authenticated;

-- Keep all writes to game tables strictly inside SECURITY DEFINER RPCs
revoke insert, update, delete on table public.rooms from anon, authenticated;
revoke insert, update, delete on table public.room_players from anon, authenticated;
revoke insert, update, delete on table public.matches from anon, authenticated;
revoke insert, update, delete on table public.match_events from anon, authenticated;

-- CRITICAL: match_secrets intentionally has NO policies at all.
-- Neither public, anon, nor authenticated can SELECT, INSERT, UPDATE, or DELETE match_secrets directly.
revoke all on table public.match_secrets from public, anon, authenticated;

-- =====================================================================
-- SERVER-AUTHORITATIVE GAME ENGINE RPCs (SECURITY DEFINER)
-- =====================================================================

create or replace function public._build_shuffled_deck()
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  suits text[] := array['S','H','D','C'];
  ranks text[] := array['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
  deck jsonb := '[]'::jsonb;
  s text;
  r int;
begin
  select jsonb_agg(card order by random())
  into deck
  from (
    select jsonb_build_object(
      'id', u.suit_code || '-' || (gn.rank_num - 1)::text,
      'suit', u.suit_code,
      'rankIdx', gn.rank_num - 1,
      'rank', ranks[gn.rank_num]
    ) as card
    from unnest(suits) as u(suit_code)
    cross join generate_series(1, 13) as gn(rank_num)
  ) t;
  return deck;
end;
$$;

-- Create a private/public room with a unique 6-character code
create or replace function public.create_room(
  p_mode text default 'friends',
  p_max_players int default 4
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_room_id uuid;
  v_profile public.profiles%rowtype;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found then
    insert into public.profiles (id, username, avatar_key)
    values (v_uid, 'Player' || substr(v_uid::text, 1, 4), 'ace')
    returning * into v_profile;
  end if;

  loop
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (select 1 from public.rooms where code = v_code);
  end loop;

  insert into public.rooms (code, host_id, mode, max_players, status)
  values (v_code, v_uid, p_mode, greatest(2, least(6, p_max_players)), 'waiting')
  returning id into v_room_id;

  insert into public.room_players (room_id, user_id, seat_index, is_bot, display_name, avatar_key, ready)
  values (v_room_id, v_uid, 0, false, v_profile.username, v_profile.avatar_key, true);

  return jsonb_build_object('room_id', v_room_id, 'code', v_code, 'seat_index', 0);
end;
$$;

-- Join a waiting room by 6-char code
create or replace function public.join_room_by_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_profile public.profiles%rowtype;
  v_seat int;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;

  select * into v_room from public.rooms
  where code = upper(trim(p_code)) and status = 'waiting'
  for update;

  if not found then raise exception 'Room not found or already started'; end if;

  select seat_index into v_seat from public.room_players
  where room_id = v_room.id and user_id = v_uid;
  if found then
    return jsonb_build_object('room_id', v_room.id, 'code', v_room.code, 'seat_index', v_seat);
  end if;

  select g.seat_num into v_seat
  from generate_series(0, v_room.max_players - 1) as g(seat_num)
  where not exists (
    select 1 from public.room_players rp
    where rp.room_id = v_room.id and rp.seat_index = g.seat_num
  )
  order by g.seat_num
  limit 1;

  if v_seat is null then raise exception 'Room is full'; end if;

  select * into v_profile from public.profiles where id = v_uid;
  insert into public.room_players (room_id, user_id, seat_index, is_bot, display_name, avatar_key, ready)
  values (
    v_room.id,
    v_uid,
    v_seat,
    false,
    coalesce(v_profile.username, 'Player'),
    coalesce(v_profile.avatar_key, 'ace'),
    true
  );

  return jsonb_build_object('room_id', v_room.id, 'code', v_room.code, 'seat_index', v_seat);
end;
$$;

-- Host-only: remove a player from a waiting room before match start
create or replace function public.kick_player(p_room_id uuid, p_seat_index int)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_deleted int;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;

  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then raise exception 'Room not found'; end if;
  if v_room.host_id <> v_uid then raise exception 'Only the host can remove players'; end if;
  if v_room.status <> 'waiting' then raise exception 'Cannot remove players after match starts'; end if;
  if p_seat_index = 0 then raise exception 'Host cannot be removed'; end if;

  delete from public.room_players
  where room_id = p_room_id and seat_index = p_seat_index;

  get diagnostics v_deleted = row_count;
  return jsonb_build_object('removed', v_deleted > 0, 'seat_index', p_seat_index);
end;
$$;

-- Quick match into an open waiting room for the chosen mode, or create one
create or replace function public.quick_match(p_mode text default 'classic')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_max int := case p_mode when 'bold4' then 5 when 'contest' then 6 else 4 end;
begin
  select r.code into v_code
  from public.rooms r
  where r.mode = p_mode and r.status = 'waiting'
    and (select count(*) from public.room_players rp where rp.room_id = r.id) < r.max_players
  order by r.created_at asc
  limit 1;

  if v_code is not null then
    return public.join_room_by_code(v_code);
  end if;

  return public.create_room(p_mode, v_max);
end;
$$;

-- Start match: shuffle 52 cards server-side and deal into match_secrets
create or replace function public.start_match(p_room_id uuid, p_fill_bots bool default true)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_match_id uuid;
  v_deck jsonb;
  v_hands jsonb := '{}'::jsonb;
  v_counts jsonb := '[]'::jsonb;
  v_player_count int;
  v_bot_names text[] := array['Maria','Richard','Justin','Zara','Leo'];
  v_bot_keys text[] := array['maria','richard','justin','zara','leo'];
  i int;
  v_card jsonb;
  v_seat int;
  v_seat_hand jsonb;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then raise exception 'Room not found'; end if;
  if v_room.host_id <> v_uid then raise exception 'Only the host can start the match'; end if;
  if v_room.status <> 'waiting' then raise exception 'Match already started'; end if;

  if p_fill_bots then
    for i in 0 .. v_room.max_players - 1 loop
      if not exists (select 1 from public.room_players where room_id = p_room_id and seat_index = i) then
        insert into public.room_players (room_id, user_id, seat_index, is_bot, bot_profile, display_name, avatar_key, ready)
        values (
          p_room_id,
          null,
          i,
          true,
          v_bot_keys[(i % 5) + 1],
          v_bot_names[(i % 5) + 1],
          v_bot_keys[(i % 5) + 1],
          true
        );
      end if;
    end loop;
  end if;

  select count(*) into v_player_count from public.room_players where room_id = p_room_id;
  if v_player_count < 2 then raise exception 'Need at least 2 players to start'; end if;

  v_deck := public._build_shuffled_deck();

  for i in 0 .. v_player_count - 1 loop
    v_hands := jsonb_set(v_hands, array[i::text], '[]'::jsonb, true);
  end loop;

  for i in 0 .. 51 loop
    v_seat := i % v_player_count;
    v_card := v_deck -> i;
    v_seat_hand := coalesce(v_hands -> v_seat::text, '[]'::jsonb) || jsonb_build_array(v_card);
    v_hands := jsonb_set(v_hands, array[v_seat::text], v_seat_hand, true);
  end loop;

  for i in 0 .. v_player_count - 1 loop
    v_counts := v_counts || jsonb_build_array(jsonb_array_length(v_hands -> i::text));
  end loop;

  insert into public.matches (room_id, phase, required_rank_idx, turn_seat, pile_count, player_counts)
  values (p_room_id, 'playing', 0, 0, 0, v_counts)
  returning id into v_match_id;

  insert into public.match_secrets (match_id, hands_json, pile_cards, last_play_cards)
  values (v_match_id, v_hands, '[]'::jsonb, '[]'::jsonb);

  update public.rooms set status = 'playing' where id = p_room_id;

  insert into public.match_events (match_id, event_type, payload)
  values (v_match_id, 'MATCH_STARTED', jsonb_build_object('player_count', v_player_count));

  return v_match_id;
end;
$$;

-- Return ONLY the calling user's own hand
create or replace function public.get_my_hand(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_seat int;
  v_hand jsonb;
begin
  select rp.seat_index into v_seat
  from public.matches m
  join public.room_players rp on rp.room_id = m.room_id
  where m.id = p_match_id and rp.user_id = v_uid;

  if v_seat is null then
    raise exception 'Not a participant in this match';
  end if;

  select ms.hands_json -> v_seat::text into v_hand
  from public.match_secrets ms
  where ms.match_id = p_match_id;

  return coalesce(v_hand, '[]'::jsonb);
end;
$$;

-- Play cards face-down and open the challenge window
create or replace function public.play_cards(p_match_id uuid, p_card_ids text[])
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_match public.matches%rowtype;
  v_room public.rooms%rowtype;
  v_secret public.match_secrets%rowtype;
  v_seat int;
  v_hand jsonb;
  v_new_hand jsonb := '[]'::jsonb;
  v_played jsonb := '[]'::jsonb;
  v_card jsonb;
  v_card_id text;
  v_is_final bool;
  v_window_ms int;
  v_ranks text[] := array['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
  v_last_public jsonb;
  v_counts jsonb;
begin
  if p_card_ids is null or array_length(p_card_ids, 1) < 1 then
    raise exception 'Must play at least 1 card';
  end if;

  select * into v_match from public.matches where id = p_match_id for update;
  if not found or v_match.phase <> 'playing' then
    raise exception 'Match not accepting plays right now';
  end if;

  select * into v_room from public.rooms where id = v_match.room_id;

  select rp.seat_index into v_seat
  from public.room_players rp
  where rp.room_id = v_match.room_id and rp.user_id = v_uid;

  if v_seat is null or v_seat <> v_match.turn_seat then
    raise exception 'Not your turn';
  end if;

  select * into v_secret from public.match_secrets where match_id = p_match_id for update;
  v_hand := v_secret.hands_json -> v_seat::text;

  for v_card in select * from jsonb_array_elements(v_hand) loop
    v_card_id := v_card ->> 'id';
    if v_card_id = any(p_card_ids) then
      v_played := v_played || jsonb_build_array(v_card);
    else
      v_new_hand := v_new_hand || jsonb_build_array(v_card);
    end if;
  end loop;

  if jsonb_array_length(v_played) <> array_length(p_card_ids, 1) then
    raise exception 'Invalid card selection';
  end if;

  v_is_final := jsonb_array_length(v_new_hand) = 0;
  v_window_ms := case
    when v_is_final then 5500
    when v_room.mode = 'turbo' then 3200
    else 4500
  end;

  v_last_public := jsonb_build_object(
    'seatIndex', v_seat,
    'count', jsonb_array_length(v_played),
    'declaredRankIdx', v_match.required_rank_idx,
    'declaredRank', v_ranks[v_match.required_rank_idx + 1],
    'isFinalMove', v_is_final
  );

  v_counts := jsonb_set(v_match.player_counts, array[v_seat::text], to_jsonb(jsonb_array_length(v_new_hand)));

  update public.match_secrets
  set hands_json = jsonb_set(hands_json, array[v_seat::text], v_new_hand, true),
      pile_cards = pile_cards || v_played,
      last_play_cards = v_played
  where match_id = p_match_id;

  update public.matches
  set phase = 'challenge_window',
      pile_count = jsonb_array_length(v_secret.pile_cards) + jsonb_array_length(v_played),
      player_counts = v_counts,
      last_play_public = v_last_public,
      challenge_deadline = now() + (v_window_ms || ' milliseconds')::interval,
      updated_at = now()
  where id = p_match_id;

  insert into public.match_events (match_id, event_type, payload)
  values (p_match_id, 'PLAY_MADE', v_last_public);

  return v_last_public;
end;
$$;

-- Atomic CALL BLUFF! with FOR UPDATE row lock (first challenger wins the race)
create or replace function public.call_bluff(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_match public.matches%rowtype;
  v_secret public.match_secrets%rowtype;
  v_challenger_seat int;
  v_mover_seat int;
  v_declared_rank int;
  v_was_bluff bool := false;
  v_loser_seat int;
  v_player_count int;
  v_card jsonb;
  v_revealed jsonb := '[]'::jsonb;
  v_loser_hand jsonb;
  v_mover_empty bool;
  v_winner_seat int := null;
  v_counts jsonb;
  v_result jsonb;
begin
  select * into v_match from public.matches where id = p_match_id for update;
  if not found or v_match.phase <> 'challenge_window' then
    raise exception 'No active challenge window';
  end if;

  select rp.seat_index into v_challenger_seat
  from public.room_players rp
  where rp.room_id = v_match.room_id and rp.user_id = v_uid;

  v_mover_seat := (v_match.last_play_public ->> 'seatIndex')::int;
  v_declared_rank := (v_match.last_play_public ->> 'declaredRankIdx')::int;

  if v_challenger_seat is null or v_challenger_seat = v_mover_seat then
    raise exception 'Invalid challenger';
  end if;

  select * into v_secret from public.match_secrets where match_id = p_match_id for update;
  select count(*) into v_player_count from public.room_players where room_id = v_match.room_id;

  for v_card in select * from jsonb_array_elements(v_secret.last_play_cards) loop
    if (v_card ->> 'rankIdx')::int <> v_declared_rank then
      v_was_bluff := true;
    end if;
    v_revealed := v_revealed || jsonb_build_array(
      jsonb_build_object(
        'card', v_card,
        'isMatch', ((v_card ->> 'rankIdx')::int = v_declared_rank)
      )
    );
  end loop;

  v_loser_seat := case when v_was_bluff then v_mover_seat else v_challenger_seat end;
  v_loser_hand := (v_secret.hands_json -> v_loser_seat::text) || v_secret.pile_cards;
  v_mover_empty := jsonb_array_length(v_secret.hands_json -> v_mover_seat::text) = 0;

  if v_mover_empty and not v_was_bluff then
    v_winner_seat := v_mover_seat;
  end if;

  v_counts := jsonb_set(v_match.player_counts, array[v_loser_seat::text], to_jsonb(jsonb_array_length(v_loser_hand)));

  update public.match_secrets
  set hands_json = jsonb_set(hands_json, array[v_loser_seat::text], v_loser_hand, true),
      pile_cards = '[]'::jsonb,
      last_play_cards = '[]'::jsonb
  where match_id = p_match_id;

  update public.matches
  set phase = case when v_winner_seat is not null then 'gameover' else 'playing' end,
      pile_count = 0,
      player_counts = v_counts,
      turn_seat = case when v_winner_seat is not null then v_match.turn_seat else (v_match.turn_seat + 1) % v_player_count end,
      required_rank_idx = case when v_winner_seat is not null then v_match.required_rank_idx else (v_match.required_rank_idx + 1) % 13 end,
      last_play_public = null,
      challenge_deadline = null,
      winner_seat = v_winner_seat,
      updated_at = now()
  where id = p_match_id;

  v_result := jsonb_build_object(
    'challengerSeat', v_challenger_seat,
    'moverSeat', v_mover_seat,
    'declaredRankIdx', v_declared_rank,
    'revealedCards', v_revealed,
    'wasBluff', v_was_bluff,
    'loserSeat', v_loser_seat,
    'pileTransferred', jsonb_array_length(v_secret.pile_cards),
    'winnerSeat', v_winner_seat
  );

  insert into public.match_events (match_id, event_type, payload)
  values (p_match_id, 'CHALLENGE_REVEAL', v_result);

  if v_winner_seat is not null then
    update public.rooms set status = 'finished' where id = v_match.room_id;
  end if;

  return v_result;
end;
$$;

-- Resolve expired unchallenged window
create or replace function public.resolve_timeout(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match public.matches%rowtype;
  v_secret public.match_secrets%rowtype;
  v_player_count int;
  v_mover_seat int;
  v_mover_empty bool;
begin
  select * into v_match from public.matches where id = p_match_id for update;
  if not found or v_match.phase <> 'challenge_window' then
    return jsonb_build_object('resolved', false);
  end if;
  if v_match.challenge_deadline is null or now() < v_match.challenge_deadline then
    return jsonb_build_object('resolved', false);
  end if;

  select * into v_secret from public.match_secrets where match_id = p_match_id;
  select count(*) into v_player_count from public.room_players where room_id = v_match.room_id;
  v_mover_seat := (v_match.last_play_public ->> 'seatIndex')::int;
  v_mover_empty := jsonb_array_length(v_secret.hands_json -> v_mover_seat::text) = 0;

  if v_mover_empty then
    update public.matches
    set phase = 'gameover',
        winner_seat = v_mover_seat,
        challenge_deadline = null,
        updated_at = now()
    where id = p_match_id;
    update public.rooms set status = 'finished' where id = v_match.room_id;
    insert into public.match_events (match_id, event_type, payload)
    values (p_match_id, 'MATCH_WON', jsonb_build_object('winnerSeat', v_mover_seat));
    return jsonb_build_object('resolved', true, 'winnerSeat', v_mover_seat);
  end if;

  update public.matches
  set phase = 'playing',
      turn_seat = (v_match.turn_seat + 1) % v_player_count,
      required_rank_idx = (v_match.required_rank_idx + 1) % 13,
      last_play_public = null,
      challenge_deadline = null,
      updated_at = now()
  where id = p_match_id;

  insert into public.match_events (match_id, event_type, payload)
  values (p_match_id, 'WINDOW_PASSED', jsonb_build_object('nextSeat', (v_match.turn_seat + 1) % v_player_count));

  return jsonb_build_object('resolved', true);
end;
$$;

-- Restrict internal helper and grant RPC execution to authenticated users
revoke all on function public._build_shuffled_deck() from public, anon, authenticated;

revoke all on function public.create_room(text, int) from public, anon;
grant execute on function public.create_room(text, int) to authenticated;

revoke all on function public.join_room_by_code(text) from public, anon;
grant execute on function public.join_room_by_code(text) to authenticated;

revoke all on function public.kick_player(uuid, int) from public, anon;
grant execute on function public.kick_player(uuid, int) to authenticated;

revoke all on function public.quick_match(text) from public, anon;
grant execute on function public.quick_match(text) to authenticated;

revoke all on function public.start_match(uuid, bool) from public, anon;
grant execute on function public.start_match(uuid, bool) to authenticated;

revoke all on function public.get_my_hand(uuid) from public, anon;
grant execute on function public.get_my_hand(uuid) to authenticated;

revoke all on function public.play_cards(uuid, text[]) from public, anon;
grant execute on function public.play_cards(uuid, text[]) to authenticated;

revoke all on function public.call_bluff(uuid) from public, anon;
grant execute on function public.call_bluff(uuid) to authenticated;

revoke all on function public.resolve_timeout(uuid) from public, anon;
grant execute on function public.resolve_timeout(uuid) to authenticated;

-- Enable Supabase Realtime for live room & match updates (safe to re-run)
do $$
begin
  alter publication supabase_realtime add table public.rooms;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.room_players;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.matches;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.match_events;
exception when duplicate_object then null;
end $$;
