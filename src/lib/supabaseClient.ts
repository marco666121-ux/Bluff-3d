import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { AvatarKey, Card, GameModeId, RevealedCard, ThrowableId } from '../game/types';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let clientInstance: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured || !supabaseUrl || !supabaseAnonKey) return null;
  if (!clientInstance) {
    clientInstance = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true },
      realtime: { params: { eventsPerSecond: 10 } },
    });
  }
  return clientInstance;
}

export function formatSupabaseError(err: unknown, fallback = 'Something went wrong.'): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === 'object') {
    const obj = err as { message?: unknown; error_description?: unknown; details?: unknown };
    if (typeof obj.message === 'string' && obj.message.trim()) return obj.message;
    if (typeof obj.error_description === 'string' && obj.error_description.trim()) {
      return obj.error_description;
    }
    if (typeof obj.details === 'string' && obj.details.trim()) return obj.details;
  }
  return fallback;
}

export interface OnlineProfileInput {
  username: string;
  avatarKey: AvatarKey;
}

export interface OnlineRoomRef {
  room_id: string;
  code: string;
  seat_index: number;
}

export interface OnlineRoomRow {
  id: string;
  code: string;
  host_id: string;
  mode: GameModeId;
  max_players: number;
  status: 'waiting' | 'playing' | 'finished';
  created_at: string;
}

export interface OnlineRoomPlayer {
  room_id: string;
  user_id: string | null;
  seat_index: number;
  is_bot: boolean;
  bot_profile: string | null;
  display_name: string;
  avatar_key: AvatarKey;
  ready: boolean;
}

export interface OnlineLastPlayPublic {
  seatIndex: number;
  count: number;
  declaredRankIdx: number;
  declaredRank: string;
  isFinalMove: boolean;
}

export interface OnlineMatchRow {
  id: string;
  room_id: string;
  phase: 'playing' | 'challenge_window' | 'challenge_reveal' | 'gameover';
  required_rank_idx: number;
  turn_seat: number;
  pile_count: number;
  player_counts: number[];
  last_play_public: OnlineLastPlayPublic | null;
  challenge_deadline: string | null;
  winner_seat: number | null;
  updated_at: string;
}

export interface OnlineChallengeRevealPayload {
  challengerSeat: number;
  moverSeat: number;
  declaredRankIdx: number;
  revealedCards: RevealedCard[];
  wasBluff: boolean;
  loserSeat: number;
  pileTransferred: number;
  winnerSeat: number | null;
}

export interface OnlineMatchEvent {
  id: number;
  match_id: string;
  event_type: 'MATCH_STARTED' | 'PLAY_MADE' | 'CHALLENGE_REVEAL' | 'WINDOW_PASSED' | 'MATCH_WON' | string;
  payload: Record<string, unknown>;
  created_at: string;
}

export async function ensureGuestSession(profile?: OnlineProfileInput) {
  const client = getSupabaseClient();
  if (!client) return null;

  let session = (await client.auth.getSession()).data.session;
  if (!session) {
    const { data: anonData, error } = await client.auth.signInAnonymously();
    if (error) throw error;
    session = anonData.session;
  }

  if (session?.user && profile) {
    const safeName = profile.username.trim().slice(0, 24) || 'Player';
    const clampedName = safeName.length < 2 ? `${safeName}_` : safeName;
    await client.from('profiles').upsert(
      {
        id: session.user.id,
        username: clampedName,
        avatar_key: profile.avatarKey,
      },
      { onConflict: 'id' },
    );
  }

  return session;
}

export async function createOnlineRoom(
  mode: GameModeId,
  maxPlayers: number,
  profile?: OnlineProfileInput,
): Promise<OnlineRoomRef | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  await ensureGuestSession(profile);
  const { data, error } = await client.rpc('create_room', {
    p_mode: mode,
    p_max_players: maxPlayers,
  });
  if (error) throw error;
  return data as OnlineRoomRef;
}

export async function joinOnlineRoomByCode(
  code: string,
  profile?: OnlineProfileInput,
): Promise<OnlineRoomRef | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  await ensureGuestSession(profile);
  const { data, error } = await client.rpc('join_room_by_code', {
    p_code: code.trim().toUpperCase(),
  });
  if (error) throw error;
  return data as OnlineRoomRef;
}

export async function kickOnlinePlayer(
  roomId: string,
  seatIndex: number,
): Promise<{ removed: boolean; seat_index: number }> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Online service unavailable.');
  const { data, error } = await client.rpc('kick_player', {
    p_room_id: roomId,
    p_seat_index: seatIndex,
  });
  if (error) throw error;
  return (data as { removed: boolean; seat_index: number }) ?? { removed: false, seat_index: seatIndex };
}

export async function getCurrentAuthUserId(): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session?.user?.id ?? null;
}

export async function fetchRoomSnapshot(roomId: string): Promise<{
  room: OnlineRoomRow | null;
  players: OnlineRoomPlayer[];
  latestMatch: OnlineMatchRow | null;
} | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const [roomRes, playersRes, matchRes] = await Promise.all([
    client.from('rooms').select('*').eq('id', roomId).maybeSingle(),
    client.from('room_players').select('*').eq('room_id', roomId).order('seat_index', { ascending: true }),
    client
      .from('matches')
      .select('*')
      .eq('room_id', roomId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (roomRes.error) throw roomRes.error;
  if (playersRes.error) throw playersRes.error;
  if (matchRes.error) throw matchRes.error;

  return {
    room: (roomRes.data as OnlineRoomRow | null) ?? null,
    players: ((playersRes.data as OnlineRoomPlayer[] | null) ?? []).map((p) => ({
      ...p,
      avatar_key: (p.avatar_key || 'ace') as AvatarKey,
    })),
    latestMatch: (matchRes.data as OnlineMatchRow | null) ?? null,
  };
}

export async function startOnlineMatch(roomId: string, fillBots = false): Promise<string> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  const { data, error } = await client.rpc('start_match', {
    p_room_id: roomId,
    p_fill_bots: fillBots,
  });
  if (error) throw error;
  return data as string;
}

export async function fetchOnlineMatch(matchId: string): Promise<OnlineMatchRow | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client.from('matches').select('*').eq('id', matchId).maybeSingle();
  if (error) throw error;
  return (data as OnlineMatchRow | null) ?? null;
}

export async function fetchMyOnlineHand(matchId: string): Promise<Card[]> {
  const client = getSupabaseClient();
  if (!client) return [];
  const { data, error } = await client.rpc('get_my_hand', {
    p_match_id: matchId,
  });
  if (error) throw error;
  return (Array.isArray(data) ? data : []) as Card[];
}

export async function playOnlineCards(matchId: string, cardIds: string[]): Promise<OnlineLastPlayPublic> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  const { data, error } = await client.rpc('play_cards', {
    p_match_id: matchId,
    p_card_ids: cardIds,
  });
  if (error) throw error;
  return data as OnlineLastPlayPublic;
}

export async function callOnlineBluff(matchId: string): Promise<OnlineChallengeRevealPayload> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  const { data, error } = await client.rpc('call_bluff', {
    p_match_id: matchId,
  });
  if (error) throw error;
  return data as OnlineChallengeRevealPayload;
}

export async function resolveOnlineTimeout(
  matchId: string,
): Promise<{ resolved: boolean; winnerSeat?: number | null }> {
  const client = getSupabaseClient();
  if (!client) return { resolved: false };
  const { data, error } = await client.rpc('resolve_timeout', {
    p_match_id: matchId,
  });
  if (error) throw error;
  return (data as { resolved: boolean; winnerSeat?: number | null }) ?? { resolved: false };
}

export async function fetchOnlineMatchEvents(
  matchId: string,
  afterId: number,
): Promise<OnlineMatchEvent[]> {
  const client = getSupabaseClient();
  if (!client) return [];
  const { data, error } = await client
    .from('match_events')
    .select('*')
    .eq('match_id', matchId)
    .gt('id', afterId)
    .order('id', { ascending: true })
    .limit(50);
  if (error) throw error;
  return (data as OnlineMatchEvent[] | null) ?? [];
}

export interface RealtimeHandlers {
  onQuickChat?: (payload: { seatIndex: number; text: string }) => void;
  onThrowItem?: (payload: { fromSeat: number; toSeat: number; item: ThrowableId }) => void;
  onCardFlight?: (payload: { seatIndex: number; count: number }) => void;
  onChallengeReveal?: (payload: { challengerSeat: number; loserSeat: number }) => void;
  onStatePing?: () => void;
  onPresenceSync?: (onlineIds: string[]) => void;
}

export function subscribeToRoomChannel(
  roomCode: string,
  userId: string,
  handlers: RealtimeHandlers,
  roomId?: string,
): {
  channel: RealtimeChannel | null;
  broadcastQuickChat: (seatIndex: number, text: string) => void;
  broadcastThrow: (fromSeat: number, toSeat: number, item: ThrowableId) => void;
  broadcastStatePing: () => void;
  unsubscribe: () => void;
} {
  const client = getSupabaseClient();
  if (!client) {
    return {
      channel: null,
      broadcastQuickChat: () => {},
      broadcastThrow: () => {},
      broadcastStatePing: () => {},
      unsubscribe: () => {},
    };
  }

  const channel = client.channel(`bluff-room:${roomCode.toUpperCase()}`, {
    config: {
      broadcast: { self: false },
      presence: { key: userId },
    },
  });

  channel
    .on('broadcast', { event: 'QUICK_CHAT' }, ({ payload }) => {
      handlers.onQuickChat?.(payload as { seatIndex: number; text: string });
    })
    .on('broadcast', { event: 'THROW_ITEM' }, ({ payload }) => {
      handlers.onThrowItem?.(payload as { fromSeat: number; toSeat: number; item: ThrowableId });
    })
    .on('broadcast', { event: 'CARD_FLIGHT' }, ({ payload }) => {
      handlers.onCardFlight?.(payload as { seatIndex: number; count: number });
    })
    .on('broadcast', { event: 'CHALLENGE_REVEAL' }, ({ payload }) => {
      handlers.onChallengeReveal?.(payload as { challengerSeat: number; loserSeat: number });
    })
    .on('broadcast', { event: 'STATE_PING' }, () => {
      handlers.onStatePing?.();
    })
    .on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState();
      handlers.onPresenceSync?.(Object.keys(state));
    });

  if (roomId) {
    channel
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'room_players', filter: `room_id=eq.${roomId}` },
        () => handlers.onStatePing?.(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` },
        () => handlers.onStatePing?.(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'matches', filter: `room_id=eq.${roomId}` },
        () => handlers.onStatePing?.(),
      );
  }

  channel.subscribe(async (status) => {
    if (status === 'SUBSCRIBED') {
      await channel.track({ online_at: new Date().toISOString() });
    }
  });

  return {
    channel,
    broadcastQuickChat: (seatIndex, text) => {
      channel.send({ type: 'broadcast', event: 'QUICK_CHAT', payload: { seatIndex, text } });
    },
    broadcastThrow: (fromSeat, toSeat, item) => {
      channel.send({ type: 'broadcast', event: 'THROW_ITEM', payload: { fromSeat, toSeat, item } });
    },
    broadcastStatePing: () => {
      channel.send({ type: 'broadcast', event: 'STATE_PING', payload: { ts: Date.now() } });
    },
    unsubscribe: () => {
      client.removeChannel(channel);
    },
  };
}
