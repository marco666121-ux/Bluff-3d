import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GlobeScene, GlobeSceneHandle, SceneCameraMode } from './components/GlobeScene';
import { LobbyScreen } from './components/LobbyScreen';
import { ProfileModal, RanksModal, RulesModal, SettingsModal } from './components/Modals';
import { ResultsModal } from './components/ResultsModal';
import { FriendsPlaySubmode, RoomScreen } from './components/RoomScreen';
import { TabletopHud } from './components/TabletopHud';
import { soundEngine } from './game/audio';
import {
  buildPodium,
  callBluff,
  createEmptyStats,
  createMatch,
  decideBotChallenge,
  decideBotPlay,
  finishChallengeReveal,
  getBotPersonality,
  haveAllOthersPassed,
  passChallenge,
  playCards,
  resolveUnchallenged,
  sortHand,
} from './game/engine';
import { getDefaultProfile, loadProfile, saveProfile } from './game/storage';
import {
  BOT_PERSONALITIES,
  Card,
  ChallengeReveal,
  FloatingSpeech,
  GAME_MODES,
  GameModeId,
  MatchState,
  ProfileState,
  RANKS,
  ThrowableId,
} from './game/types';
import {
  callOnlineBluff,
  createOnlineRoom,
  fetchMyOnlineHand,
  fetchOnlineMatch,
  fetchOnlineMatchEvents,
  fetchRoomSnapshot,
  formatSupabaseError,
  getCurrentAuthUserId,
  isSupabaseConfigured,
  joinOnlineRoomByCode,
  kickOnlinePlayer,
  OnlineChallengeRevealPayload,
  OnlineMatchRow,
  OnlineRoomPlayer,
  playOnlineCards,
  resolveOnlineTimeout,
  startOnlineMatch,
  subscribeToRoomChannel,
} from './lib/supabaseClient';

type Screen = 'lobby' | 'room' | 'playing' | 'results';
type ActiveModal = 'none' | 'rules' | 'profile' | 'ranks' | 'settings';

interface ActiveOnlineRoom {
  roomId: string;
  code: string;
  mySeat: number;
  isHost: boolean;
  maxPlayers: number;
  userId?: string | null;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function getSeatAngleRad(seatIndex: number, viewerSeat: number, playerCount: number): number {
  const rel = (seatIndex - viewerSeat + playerCount) % playerCount;
  // Seat 0 (viewer) at angle 0 (front +Z); clockwise goes to left (-X) -> back (-Z) -> right (+X)
  return -(rel / playerCount) * Math.PI * 2;
}

function buildHiddenCards(seatIndex: number, count: number): Card[] {
  return Array.from({ length: Math.max(0, count) }, (_, i) => ({
    id: `hidden-${seatIndex}-${i}`,
    suit: 'S',
    rankIdx: 0,
    rank: 'A',
  }));
}

function buildOnlineMatchState(
  row: OnlineMatchRow,
  roomPlayers: OnlineRoomPlayer[],
  mySeat: number,
  myHand: Card[],
  prev: MatchState | null,
  revealOverride: ChallengeReveal | null,
  passedSeats: number[],
): MatchState {
  const sortedPlayers = [...roomPlayers].sort((a, b) => a.seat_index - b.seat_index);
  const counts = Array.isArray(row.player_counts) ? row.player_counts : [];

  const players = sortedPlayers.map((rp) => {
    const isMe = rp.seat_index === mySeat;
    const count = Number(counts[rp.seat_index] ?? 0);
    return {
      id: rp.user_id || `seat-${rp.seat_index}`,
      seatIndex: rp.seat_index,
      name: rp.display_name || `Player ${rp.seat_index + 1}`,
      avatarKey: rp.avatar_key || 'ace',
      isBot: rp.is_bot,
      botProfile: (rp.bot_profile || undefined) as MatchState['players'][number]['botProfile'],
      hand: isMe ? sortHand(myHand, 'rank') : buildHiddenCards(rp.seat_index, count),
      stats: prev?.players[rp.seat_index]?.stats ?? createEmptyStats(),
    };
  });

  const lastPlay = row.last_play_public
    ? {
        seatIndex: row.last_play_public.seatIndex,
        playerName:
          players.find((p) => p.seatIndex === row.last_play_public?.seatIndex)?.name ??
          `Player ${row.last_play_public.seatIndex + 1}`,
        count: row.last_play_public.count,
        declaredRankIdx: row.last_play_public.declaredRankIdx,
        declaredRank: row.last_play_public.declaredRank ?? RANKS[row.last_play_public.declaredRankIdx] ?? 'A',
        isFinalMove: Boolean(row.last_play_public.isFinalMove),
      }
    : null;

  const phase: MatchState['phase'] = revealOverride ? 'challenge_reveal' : row.phase;

  return {
    id: row.id,
    modeId: 'friends',
    stakeMultiplier: 1,
    stakeAmount: 0,
    players,
    pile: buildHiddenCards(99, row.pile_count),
    requiredRankIdx: row.required_rank_idx,
    turnSeat: row.turn_seat,
    phase,
    lastPlayPublic: lastPlay,
    lastPlayCards: [],
    passedSeats,
    challengeDeadline: row.challenge_deadline ? new Date(row.challenge_deadline).getTime() : null,
    challengeReveal: revealOverride,
    winnerSeat: row.winner_seat,
    startedAt: prev?.id === row.id ? prev.startedAt : Date.now(),
    turnNumber: prev?.id === row.id ? prev.turnNumber + (prev.turnSeat !== row.turn_seat ? 1 : 0) : 1,
    revealedHistory: prev?.id === row.id ? prev.revealedHistory : [],
    config: {
      challengeWindowMs: 4500,
      finalMoveWindowMs: 5500,
    },
  };
}

export default function App() {
  const sceneRef = useRef<GlobeSceneHandle | null>(null);
  const [profile, setProfile] = useState<ProfileState>(() => loadProfile());
  const [screen, setScreen] = useState<Screen>('lobby');
  const [activeModal, setActiveModal] = useState<ActiveModal>('none');

  // Room / matchmaking setup state
  const [selectedMode, setSelectedMode] = useState<GameModeId>('classic');
  const [stakeMultiplier, setStakeMultiplier] = useState<number>(1);
  const [playerCount, setPlayerCount] = useState<number>(4);
  const [fillWithBots, setFillWithBots] = useState<boolean>(true);
  const [friendsSubmode, setFriendsSubmode] = useState<FriendsPlaySubmode>('passplay');
  const [roomCode, setRoomCode] = useState<string>(() => generateRoomCode());
  const [joinInputCode, setJoinInputCode] = useState<string>('');
  const [roomError, setRoomError] = useState<string | null>(null);
  const [isMatching, setIsMatching] = useState<boolean>(false);

  // Live Supabase online state
  const [onlineRoom, setOnlineRoom] = useState<ActiveOnlineRoom | null>(null);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlineRoomPlayer[]>([]);
  const [isCreatingOnlineRoom, setIsCreatingOnlineRoom] = useState<boolean>(false);
  const [isStartingOnline, setIsStartingOnline] = useState<boolean>(false);
  const [onlineMatchId, setOnlineMatchId] = useState<string | null>(null);
  const [isOnlineMatch, setIsOnlineMatch] = useState<boolean>(false);

  // Active match state
  const [match, setMatch] = useState<MatchState | null>(null);
  const [viewerSeat, setViewerSeat] = useState<number>(0);
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<'rank' | 'suit'>('rank');
  const [topDownView, setTopDownView] = useState<boolean>(false);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [challengeTimeLeftMs, setChallengeTimeLeftMs] = useState<number>(0);
  const [speeches, setSpeeches] = useState<FloatingSpeech[]>([]);
  const [showPrivacyCurtain, setShowPrivacyCurtain] = useState<boolean>(false);
  const [isPassAndPlayMultiHuman, setIsPassAndPlayMultiHuman] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const rewardedMatchIdRef = useRef<string | null>(null);
  const matchRef = useRef<MatchState | null>(null);
  matchRef.current = match;

  const onlineRoomRef = useRef<ActiveOnlineRoom | null>(null);
  onlineRoomRef.current = onlineRoom;
  const onlinePlayersRef = useRef<OnlineRoomPlayer[]>([]);
  onlinePlayersRef.current = onlinePlayers;
  const onlineMatchIdRef = useRef<string | null>(null);
  onlineMatchIdRef.current = onlineMatchId;
  const onlineHandRef = useRef<Card[]>([]);
  const lastEventIdRef = useRef<number>(0);
  const onlineRevealHoldRef = useRef<ChallengeReveal | null>(null);
  const onlineRevealTimerRef = useRef<number | null>(null);
  const onlinePollingRef = useRef<boolean>(false);
  const onlineTimeoutAttemptedAtRef = useRef<number>(0);
  const onlinePassedSeatsRef = useRef<number[]>([]);
  const lastSeenPlayKeyRef = useRef<string | null>(null);

  const realtimeRef = useRef<ReturnType<typeof subscribeToRoomChannel> | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Sync audio preference
  useEffect(() => {
    soundEngine.setEnabled(profile.soundEnabled);
    saveProfile(profile);
  }, [profile]);

  // Mirror state machine to body dataset for accessibility & test harnesses
  useEffect(() => {
    if (screen === 'lobby') document.body.dataset.state = 'title';
    else if (screen === 'room') document.body.dataset.state = 'lobby';
    else if (screen === 'playing') document.body.dataset.state = 'playing';
    else document.body.dataset.state = 'gameover';
  }, [screen]);

  // Cleanup reveal and toast timers on unmount
  useEffect(() => {
    return () => {
      if (onlineRevealTimerRef.current) {
        window.clearTimeout(onlineRevealTimerRef.current);
      }
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMsg(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  const pushSpeech = useCallback(
    (seatIndex: number, text: string, variant: FloatingSpeech['variant'] = 'normal', durationMs = 2400) => {
      const id = `${seatIndex}-${Date.now()}-${Math.random()}`;
      setSpeeches((prev) => [
        ...prev.filter((s) => s.seatIndex !== seatIndex),
        { id, seatIndex, text, variant, expiresAt: Date.now() + durationMs },
      ]);
      window.setTimeout(() => {
        setSpeeches((prev) => prev.filter((s) => s.id !== id));
      }, durationMs);
    },
    [],
  );

  const clearOnlineState = useCallback(() => {
    if (onlineRevealTimerRef.current) {
      window.clearTimeout(onlineRevealTimerRef.current);
      onlineRevealTimerRef.current = null;
    }
    onlineRevealHoldRef.current = null;
    onlineMatchIdRef.current = null;
    onlineHandRef.current = [];
    lastEventIdRef.current = 0;
    onlinePassedSeatsRef.current = [];
    lastSeenPlayKeyRef.current = null;
    setOnlineRoom(null);
    setOnlinePlayers([]);
    setOnlineMatchId(null);
    setIsOnlineMatch(false);
    setIsStartingOnline(false);
    setIsCreatingOnlineRoom(false);
  }, []);

  // Create a real Supabase room for Online Room Code mode
  const ensureOnlineRoomCreated = useCallback(
    async (maxPlayers: number) => {
      if (!isSupabaseConfigured) return;
      setIsCreatingOnlineRoom(true);
      setRoomError(null);
      setRoomCode('');
      try {
        const res = await createOnlineRoom('friends', maxPlayers, {
          username: profile.username,
          avatarKey: profile.avatarKey,
        });
        if (!res) return;
        const authUserId = await getCurrentAuthUserId();
        const active: ActiveOnlineRoom = {
          roomId: res.room_id,
          code: res.code,
          mySeat: res.seat_index,
          isHost: res.seat_index === 0,
          maxPlayers,
          userId: authUserId,
        };
        setOnlineRoom(active);
        setRoomCode(res.code);
        setViewerSeat(res.seat_index);
        const snap = await fetchRoomSnapshot(res.room_id);
        if (snap) {
          setOnlinePlayers(snap.players);
          if (snap.room) {
            setOnlineRoom((prev) => (prev ? { ...prev, maxPlayers: snap.room!.max_players } : prev));
          }
        }
      } catch (err) {
        setRoomCode('');
        setRoomError(formatSupabaseError(err, 'Unable to create online room.'));
      } finally {
        setIsCreatingOnlineRoom(false);
      }
    },
    [profile.avatarKey, profile.username],
  );

  // Sync a live online match from Supabase (events + public match row + own private hand)
  const syncOnlineMatch = useCallback(
    async (matchId: string, roomPlayersOverride?: OnlineRoomPlayer[], initialRow?: OnlineMatchRow) => {
      if (onlinePollingRef.current) return;
      const room = onlineRoomRef.current;
      if (!room) return;
      onlinePollingRef.current = true;
      try {
        const [row, events] = await Promise.all([
          initialRow ? Promise.resolve(initialRow) : fetchOnlineMatch(matchId),
          fetchOnlineMatchEvents(matchId, lastEventIdRef.current),
        ]);
        if (!row) return;

        const players = roomPlayersOverride ?? onlinePlayersRef.current;
        const mySeat = room.mySeat;
        const isFreshMatch = onlineMatchIdRef.current !== matchId;

        if (isFreshMatch) {
          rewardedMatchIdRef.current = null;
          setOnlineMatchId(matchId);
          onlineMatchIdRef.current = matchId;
          setIsOnlineMatch(true);
          setIsPassAndPlayMultiHuman(false);
          setShowPrivacyCurtain(false);
          setTopDownView(false);
          setSelectedCardIds([]);
          setSpeeches([]);
          setViewerSeat(mySeat);
          onlinePassedSeatsRef.current = [];
          onlineRevealHoldRef.current = null;
          lastEventIdRef.current = events.length > 0 ? events[events.length - 1].id : 0;
          const hand = await fetchMyOnlineHand(matchId);
          onlineHandRef.current = hand;
          const nextState = buildOnlineMatchState(row, players, mySeat, hand, null, null, []);
          setMatch(nextState);
          setScreen('playing');
          soundEngine.playCardThrow(3);
          return;
        }

        let needHandRefresh = false;

        // Track new play_made/challenge_reveal/window_passed events for 3D animations & sounds
        for (const ev of events) {
          lastEventIdRef.current = Math.max(lastEventIdRef.current, ev.id);
          if (ev.event_type === 'PLAY_MADE') {
            const p = ev.payload as {
              seatIndex: number;
              count: number;
              declaredRank: string;
              isFinalMove?: boolean;
            };
            const angle = getSeatAngleRad(p.seatIndex, mySeat, Math.max(2, players.length));
            soundEngine.playCardThrow(p.count);
            sceneRef.current?.throwCardsToPile(angle, p.count, p.seatIndex === mySeat);
            pushSpeech(
              p.seatIndex,
              `${p.count} × ${p.declaredRank}${p.isFinalMove ? ' (Last!)' : ''}`,
              'claim',
              2800,
            );
            onlinePassedSeatsRef.current = [];
            if (p.seatIndex === mySeat) needHandRefresh = true;
          } else if (ev.event_type === 'CHALLENGE_REVEAL') {
            const rev = ev.payload as unknown as OnlineChallengeRevealPayload;
            const challengerName =
              players.find((pl) => pl.seat_index === rev.challengerSeat)?.display_name ??
              `Player ${rev.challengerSeat + 1}`;
            const moverName =
              players.find((pl) => pl.seat_index === rev.moverSeat)?.display_name ??
              `Player ${rev.moverSeat + 1}`;
            const loserName =
              players.find((pl) => pl.seat_index === rev.loserSeat)?.display_name ??
              `Player ${rev.loserSeat + 1}`;

            const uiReveal: ChallengeReveal = {
              challengerSeat: rev.challengerSeat,
              challengerName,
              moverSeat: rev.moverSeat,
              moverName,
              declaredRankIdx: rev.declaredRankIdx,
              declaredRank: RANKS[rev.declaredRankIdx] ?? 'A',
              revealedCards: rev.revealedCards,
              wasBluff: rev.wasBluff,
              loserSeat: rev.loserSeat,
              loserName,
              pileTransferred: rev.pileTransferred,
              finalMoveResolved: rev.winnerSeat !== null,
              winnerSeat: rev.winnerSeat,
            };

            onlineRevealHoldRef.current = uiReveal;
            onlinePassedSeatsRef.current = [];
            soundEngine.playBluffSlam();
            pushSpeech(rev.challengerSeat, 'BLUFF!', 'bluff', 2200);
            const loserAngle = getSeatAngleRad(rev.loserSeat, mySeat, Math.max(2, players.length));
            sceneRef.current?.triggerChallengeFlip(rev.revealedCards, loserAngle, rev.wasBluff);
            window.setTimeout(() => {
              soundEngine.playChallengeResult(rev.wasBluff);
            }, 420);

            if (onlineRevealTimerRef.current) {
              window.clearTimeout(onlineRevealTimerRef.current);
            }
            onlineRevealTimerRef.current = window.setTimeout(async () => {
              onlineRevealHoldRef.current = null;
              onlineRevealTimerRef.current = null;
              const freshId = onlineMatchIdRef.current;
              if (!freshId) return;
              try {
                const [freshRow, freshHand] = await Promise.all([
                  fetchOnlineMatch(freshId),
                  fetchMyOnlineHand(freshId),
                ]);
                if (freshRow) {
                  onlineHandRef.current = freshHand;
                  setMatch((prev) =>
                    buildOnlineMatchState(
                      freshRow,
                      onlinePlayersRef.current,
                      room.mySeat,
                      freshHand,
                      prev,
                      null,
                      onlinePassedSeatsRef.current,
                    ),
                  );
                }
              } catch {
                // next poll will reconcile
              }
            }, 2450);

            if (rev.loserSeat === mySeat) needHandRefresh = true;
          } else if (ev.event_type === 'WINDOW_PASSED') {
            onlinePassedSeatsRef.current = [];
          } else if (ev.event_type === 'MATCH_WON') {
            needHandRefresh = true;
          }
        }

        // Refresh local hand whenever server card count for our seat disagrees with cached hand
        const serverMyCount = Number(row.player_counts?.[mySeat] ?? onlineHandRef.current.length);
        if (needHandRefresh || serverMyCount !== onlineHandRef.current.length) {
          onlineHandRef.current = await fetchMyOnlineHand(matchId);
        }

        const playKey = row.last_play_public
          ? `${row.last_play_public.seatIndex}:${row.last_play_public.count}:${row.last_play_public.declaredRankIdx}:${row.pile_count}`
          : null;
        if (playKey !== lastSeenPlayKeyRef.current) {
          lastSeenPlayKeyRef.current = playKey;
          if (!playKey) onlinePassedSeatsRef.current = [];
        }

        setMatch((prev) =>
          buildOnlineMatchState(
            row,
            players,
            mySeat,
            onlineHandRef.current,
            prev,
            onlineRevealHoldRef.current,
            onlinePassedSeatsRef.current,
          ),
        );
      } catch (err) {
        console.error('Online match sync error:', err);
      } finally {
        onlinePollingRef.current = false;
      }
    },
    [pushSpeech],
  );

  // Sync waiting room snapshot (players, kick detection & transition to live match when host starts)
  const syncWaitingRoom = useCallback(async () => {
    const room = onlineRoomRef.current;
    if (!room) return;
    try {
      const snap = await fetchRoomSnapshot(room.roomId);
      if (!snap) return;

      if (snap.room?.status === 'waiting' && snap.players.length > 0) {
        const stillSeated = snap.players.some(
          (p) => p.seat_index === room.mySeat && (!room.userId || p.user_id === room.userId),
        );
        if (!stillSeated) {
          clearOnlineState();
          setRoomCode('');
          setRoomError('Removed by host');
          return;
        }
      }

      setOnlinePlayers(snap.players);
      if (snap.room && snap.room.max_players !== room.maxPlayers) {
        setOnlineRoom((prev) => (prev ? { ...prev, maxPlayers: snap.room!.max_players } : prev));
      }
      if (snap.latestMatch && (snap.room?.status === 'playing' || snap.room?.status === 'finished')) {
        await syncOnlineMatch(snap.latestMatch.id, snap.players, snap.latestMatch);
      }
    } catch (err) {
      console.error('Room sync error:', err);
    }
  }, [clearOnlineState, syncOnlineMatch]);

  // Launch a local match (vs Fair AI Bots or Pass & Play)
  const startNewMatch = useCallback(
    (modeId: GameModeId, count: number, stakeMult: number, multiHumanPassPlay: boolean, botsEnabled: boolean) => {
      clearOnlineState();
      const players = Array.from({ length: count }, (_, idx) => {
        if (idx === 0) {
          return {
            id: profile.id,
            name: profile.username,
            avatarKey: profile.avatarKey,
            isBot: false,
          };
        }
        if (multiHumanPassPlay && (!botsEnabled || idx === 1)) {
          const avatars = ['maria', 'richard', 'justin', 'zara', 'leo'] as const;
          return {
            id: `local-seat-${idx}`,
            name: `Player ${idx + 1}`,
            avatarKey: avatars[(idx - 1) % avatars.length],
            isBot: false,
          };
        }
        const bot = BOT_PERSONALITIES[(idx - 1) % BOT_PERSONALITIES.length];
        return {
          id: `bot-${bot.id}-${idx}`,
          name: bot.name,
          avatarKey: bot.avatarKey,
          isBot: true,
          botProfile: bot.id,
        };
      });

      const created = createMatch({
        modeId,
        stakeMultiplier: stakeMult,
        players,
      });

      rewardedMatchIdRef.current = null;
      setMatch(created);
      setViewerSeat(0);
      setSelectedCardIds([]);
      setElapsedMs(0);
      setChallengeTimeLeftMs(0);
      setSpeeches([]);
      setIsPassAndPlayMultiHuman(multiHumanPassPlay && players.filter((p) => !p.isBot).length > 1);
      setShowPrivacyCurtain(false);
      setTopDownView(false);
      setScreen('playing');
      soundEngine.playCardThrow(3);
    },
    [clearOnlineState, profile.avatarKey, profile.id, profile.username],
  );

  // Support ?autostart=1 to jump directly into active gameplay
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      startNewMatch('classic', 4, 1, false, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Supabase Realtime channel subscription for active online room
  useEffect(() => {
    if (!isSupabaseConfigured || !onlineRoom) {
      realtimeRef.current?.unsubscribe();
      realtimeRef.current = null;
      return;
    }

    const sub = subscribeToRoomChannel(
      onlineRoom.code,
      profile.id,
      {
        onQuickChat: ({ seatIndex, text }) => {
          pushSpeech(seatIndex, text, 'normal');
          soundEngine.playChatPop();
        },
        onThrowItem: ({ fromSeat, toSeat, item }) => {
          const cur = matchRef.current;
          if (!cur) return;
          const n = cur.players.length;
          const fromAng = getSeatAngleRad(fromSeat, viewerSeat, n);
          const toAng = getSeatAngleRad(toSeat, viewerSeat, n);
          soundEngine.playThrowableWhoosh();
          sceneRef.current?.launchThrowable(fromAng, toAng, item);
          window.setTimeout(() => soundEngine.playThrowableImpact(), 580);
        },
        onStatePing: () => {
          if (onlineMatchIdRef.current) {
            void syncOnlineMatch(onlineMatchIdRef.current);
          } else {
            void syncWaitingRoom();
          }
        },
      },
      onlineRoom.roomId,
    );

    realtimeRef.current = sub;
    return () => {
      sub.unsubscribe();
      if (realtimeRef.current === sub) realtimeRef.current = null;
    };
  }, [onlineRoom?.code, onlineRoom?.roomId, profile.id, pushSpeech, syncOnlineMatch, syncWaitingRoom, viewerSeat]);

  // Reliable polling fallback for waiting rooms (works even if Realtime publication wasn't enabled yet)
  useEffect(() => {
    if (!isSupabaseConfigured || screen !== 'room' || selectedMode !== 'friends' || friendsSubmode !== 'online' || !onlineRoom) {
      return;
    }
    void syncWaitingRoom();
    const id = window.setInterval(() => {
      void syncWaitingRoom();
    }, 1200);
    return () => window.clearInterval(id);
  }, [friendsSubmode, onlineRoom?.roomId, screen, selectedMode, syncWaitingRoom]);

  // Reliable polling fallback during live online matches
  useEffect(() => {
    if (!isOnlineMatch || !onlineMatchId || screen !== 'playing') return;
    const id = window.setInterval(() => {
      void syncOnlineMatch(onlineMatchId);
    }, 900);
    return () => window.clearInterval(id);
  }, [isOnlineMatch, onlineMatchId, screen, syncOnlineMatch]);

  // Execute a play for any seat (shared local engine OR server-authoritative Supabase RPC)
  const executePlay = useCallback(
    (seatIndex: number, cardIds: string[]) => {
      const current = matchRef.current;
      if (!current || current.phase !== 'playing') return;

      if (isOnlineMatch && onlineMatchIdRef.current) {
        if (seatIndex !== viewerSeat) return;
        const mId = onlineMatchIdRef.current;
        setSelectedCardIds([]);
        void playOnlineCards(mId, cardIds)
          .then(async () => {
            realtimeRef.current?.broadcastStatePing();
            await syncOnlineMatch(mId);
          })
          .catch((err) => {
            showToast(formatSupabaseError(err, 'Unable to play cards.'));
          });
        return;
      }

      try {
        const next = playCards(current, seatIndex, cardIds);
        setMatch(next);
        setSelectedCardIds([]);
        const count = cardIds.length;
        const rankLabel = RANKS[current.requiredRankIdx];
        const angle = getSeatAngleRad(seatIndex, viewerSeat, current.players.length);
        soundEngine.playCardThrow(count);
        sceneRef.current?.throwCardsToPile(angle, count, seatIndex === viewerSeat);
        pushSpeech(
          seatIndex,
          `${count} × ${rankLabel}${next.lastPlayPublic?.isFinalMove ? ' (Last!)' : ''}`,
          'claim',
          2800,
        );
      } catch (err) {
        console.error(err);
      }
    },
    [isOnlineMatch, pushSpeech, showToast, syncOnlineMatch, viewerSeat],
  );

  // Execute a bluff challenge for any seat
  const executeChallenge = useCallback(
    (challengerSeat: number) => {
      const current = matchRef.current;
      if (!current || current.phase !== 'challenge_window') return;

      if (isOnlineMatch && onlineMatchIdRef.current) {
        if (challengerSeat !== viewerSeat) return;
        const mId = onlineMatchIdRef.current;
        void callOnlineBluff(mId)
          .then(async () => {
            realtimeRef.current?.broadcastStatePing();
            await syncOnlineMatch(mId);
          })
          .catch((err) => {
            showToast(formatSupabaseError(err, 'Unable to call bluff.'));
          });
        return;
      }

      try {
        const next = callBluff(current, challengerSeat);
        setMatch(next);
        const rev = next.challengeReveal!;
        soundEngine.playBluffSlam();
        pushSpeech(challengerSeat, 'BLUFF!', 'bluff', 2200);

        const loserAngle = getSeatAngleRad(rev.loserSeat, viewerSeat, next.players.length);
        sceneRef.current?.triggerChallengeFlip(rev.revealedCards, loserAngle, rev.wasBluff);

        window.setTimeout(() => {
          soundEngine.playChallengeResult(rev.wasBluff);
        }, 420);
      } catch (err) {
        console.error(err);
      }
    },
    [isOnlineMatch, pushSpeech, showToast, syncOnlineMatch, viewerSeat],
  );

  // Pass challenge window
  const executePass = useCallback(
    (seatIndex: number) => {
      const current = matchRef.current;
      if (!current || current.phase !== 'challenge_window') return;

      if (isOnlineMatch) {
        if (!onlinePassedSeatsRef.current.includes(seatIndex)) {
          onlinePassedSeatsRef.current = [...onlinePassedSeatsRef.current, seatIndex];
          setMatch((prev) =>
            prev ? { ...prev, passedSeats: [...onlinePassedSeatsRef.current] } : prev,
          );
        }
        return;
      }

      const updated = passChallenge(current, seatIndex);
      if (haveAllOthersPassed(updated)) {
        const resolved = resolveUnchallenged(updated);
        setMatch(resolved);
      } else {
        setMatch(updated);
      }
    },
    [isOnlineMatch],
  );

  // Match clock & challenge countdown timer (10Hz updates, never 60Hz React state)
  useEffect(() => {
    if (!match || screen !== 'playing') return;
    const id = window.setInterval(() => {
      const cur = matchRef.current;
      if (!cur) return;
      setElapsedMs(Date.now() - cur.startedAt);
      if (cur.phase === 'challenge_window' && cur.challengeDeadline) {
        const left = cur.challengeDeadline - Date.now();
        setChallengeTimeLeftMs(Math.max(0, left));
        if (left <= 0) {
          if (isOnlineMatch && onlineMatchIdRef.current) {
            const now = Date.now();
            if (now - onlineTimeoutAttemptedAtRef.current > 800) {
              onlineTimeoutAttemptedAtRef.current = now;
              const mId = onlineMatchIdRef.current;
              void resolveOnlineTimeout(mId)
                .then((res) => {
                  if (res.resolved) {
                    realtimeRef.current?.broadcastStatePing();
                  }
                  return syncOnlineMatch(mId);
                })
                .catch(() => {});
            }
          } else {
            setMatch(resolveUnchallenged(cur));
          }
        }
      } else {
        setChallengeTimeLeftMs(0);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [isOnlineMatch, match?.id, screen, syncOnlineMatch]);

  // Challenge reveal hold -> advance turn or gameover (offline mode only; online handles its own hold timer)
  useEffect(() => {
    if (isOnlineMatch || !match || match.phase !== 'challenge_reveal') return;
    const id = window.setTimeout(() => {
      const cur = matchRef.current;
      if (!cur || cur.phase !== 'challenge_reveal') return;
      setMatch(finishChallengeReveal(cur));
    }, 2450);
    return () => window.clearTimeout(id);
  }, [isOnlineMatch, match?.phase, match?.turnNumber]);

  // Handle Pass & Play privacy curtain switch when turn moves to a different human player
  useEffect(() => {
    if (isOnlineMatch || !match || match.phase !== 'playing' || !isPassAndPlayMultiHuman) return;
    const activePlayer = match.players[match.turnSeat];
    if (activePlayer && !activePlayer.isBot && match.turnSeat !== viewerSeat) {
      setViewerSeat(match.turnSeat);
      setSelectedCardIds([]);
      setShowPrivacyCurtain(true);
    }
  }, [isOnlineMatch, isPassAndPlayMultiHuman, match?.phase, match?.turnSeat, viewerSeat]);

  // Handle gameover -> Victory splash + coin/trophy rewards + 3D coin burst
  useEffect(() => {
    if (!match || match.phase !== 'gameover') return;
    if (rewardedMatchIdRef.current === match.id) return;
    rewardedMatchIdRef.current = match.id;

    soundEngine.playVictoryFanfare();
    sceneRef.current?.triggerVictoryBurst();

    const selfSeat = isOnlineMatch ? viewerSeat : 0;
    const podium = buildPodium(match);
    const selfEntry = podium.find((e) => e.player.seatIndex === selfSeat);
    if (selfEntry) {
      setProfile((prev) => ({
        ...prev,
        coins: Math.max(100, prev.coins + selfEntry.coinDelta),
        trophies: prev.trophies + (selfEntry.isWinner ? 35 : selfEntry.rank === 2 ? 12 : 4),
        diamonds: prev.diamonds + (selfEntry.isWinner ? 3 : 0),
        wins: prev.wins + (selfEntry.isWinner ? 1 : 0),
        matchesPlayed: prev.matchesPlayed + 1,
        bluffsSurvivedTotal: prev.bluffsSurvivedTotal + selfEntry.player.stats.bluffsSurvived,
        bluffsCaughtTotal: prev.bluffsCaughtTotal + selfEntry.player.stats.bluffsCaught,
      }));
    }

    const id = window.setTimeout(() => {
      setScreen('results');
    }, 320);
    return () => window.clearTimeout(id);
  }, [isOnlineMatch, match?.id, match?.phase, viewerSeat]);

  // Fair AI Bot turn execution (offline mode)
  useEffect(() => {
    if (isOnlineMatch || !match || screen !== 'playing' || match.phase !== 'playing') return;
    const actor = match.players[match.turnSeat];
    if (!actor || !actor.isBot) return;

    const personality = getBotPersonality(actor.botProfile);
    const delay =
      personality.thinkMinMs +
      Math.random() * Math.max(200, personality.thinkMaxMs - personality.thinkMinMs);

    const timer = window.setTimeout(() => {
      const cur = matchRef.current;
      if (!cur || cur.phase !== 'playing' || cur.turnSeat !== actor.seatIndex) return;
      const cardIds = decideBotPlay({
        ownHand: cur.players[actor.seatIndex].hand,
        requiredRankIdx: cur.requiredRankIdx,
        pileCount: cur.pile.length,
        turnNumber: cur.turnNumber,
        personality,
      });
      executePlay(actor.seatIndex, cardIds);
    }, delay);

    return () => window.clearTimeout(timer);
  }, [executePlay, isOnlineMatch, match?.phase, match?.turnNumber, match?.turnSeat, screen]);

  // Fair AI Bot challenge window decisions (offline mode)
  useEffect(() => {
    if (
      isOnlineMatch ||
      !match ||
      screen !== 'playing' ||
      match.phase !== 'challenge_window' ||
      !match.lastPlayPublic
    ) {
      return;
    }
    const lastPlay = match.lastPlayPublic;
    const timers: number[] = [];

    match.players.forEach((p) => {
      if (!p.isBot || p.seatIndex === lastPlay.seatIndex) return;
      if (match.passedSeats.includes(p.seatIndex)) return;

      const personality = getBotPersonality(p.botProfile);
      const willCall = decideBotChallenge({
        ownHand: p.hand,
        moverCardCountAfterPlay: match.players[lastPlay.seatIndex].hand.length,
        declaredRankIdx: lastPlay.declaredRankIdx,
        declaredCount: lastPlay.count,
        isFinalMove: lastPlay.isFinalMove,
        pileCount: match.pile.length,
        personality,
        revealedHistory: match.revealedHistory,
        moverSeat: lastPlay.seatIndex,
      });

      const windowMs = lastPlay.isFinalMove
        ? match.config.finalMoveWindowMs
        : match.config.challengeWindowMs;

      if (willCall) {
        const delay = 750 + Math.random() * Math.max(500, windowMs * 0.45);
        timers.push(
          window.setTimeout(() => {
            const cur = matchRef.current;
            if (cur && cur.phase === 'challenge_window') {
              executeChallenge(p.seatIndex);
            }
          }, delay),
        );
      } else {
        const passDelay = 1100 + Math.random() * Math.max(700, windowMs * 0.52);
        timers.push(
          window.setTimeout(() => {
            const cur = matchRef.current;
            if (cur && cur.phase === 'challenge_window') {
              executePass(p.seatIndex);
            }
          }, passDelay),
        );
      }
    });

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [
    executeChallenge,
    executePass,
    isOnlineMatch,
    match?.lastPlayPublic?.seatIndex,
    match?.phase,
    match?.turnNumber,
    screen,
  ]);

  // Keyboard shortcuts: Enter (play), B (Call Bluff), Space (Let Pass)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeModal !== 'none') {
        if (e.key === 'Escape') setActiveModal('none');
        return;
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (screen === 'playing' && match) {
        if (
          e.key === 'Enter' &&
          match.phase === 'playing' &&
          match.turnSeat === viewerSeat &&
          selectedCardIds.length > 0
        ) {
          e.preventDefault();
          executePlay(viewerSeat, selectedCardIds);
        } else if (
          (e.key === 'b' || e.key === 'B') &&
          match.phase === 'challenge_window' &&
          match.lastPlayPublic?.seatIndex !== viewerSeat
        ) {
          e.preventDefault();
          executeChallenge(viewerSeat);
        } else if (
          e.key === ' ' &&
          match.phase === 'challenge_window' &&
          match.lastPlayPublic?.seatIndex !== viewerSeat
        ) {
          e.preventDefault();
          executePass(viewerSeat);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, executeChallenge, executePass, executePlay, match, screen, selectedCardIds, viewerSeat]);

  const handleSelectMode = (modeId: GameModeId) => {
    soundEngine.playClick();
    const cfg = GAME_MODES.find((m) => m.id === modeId) ?? GAME_MODES[0];
    setSelectedMode(modeId);
    setPlayerCount(cfg.defaultPlayers);
    setStakeMultiplier(1);
    setRoomError(null);
    clearOnlineState();
    if (modeId === 'friends' && isSupabaseConfigured && friendsSubmode === 'online') {
      void ensureOnlineRoomCreated(cfg.defaultPlayers);
    } else {
      setRoomCode(generateRoomCode());
    }
    setScreen('room');
  };

  const handleChangeFriendsSubmode = (sub: FriendsPlaySubmode) => {
    soundEngine.playClick();
    setRoomError(null);
    setFriendsSubmode(sub);
    if (sub === 'online' && isSupabaseConfigured) {
      if (!onlineRoomRef.current) {
        void ensureOnlineRoomCreated(playerCount);
      }
    } else if (sub === 'passplay') {
      clearOnlineState();
      setRoomCode(generateRoomCode());
    }
  };

  const handleChangePlayerCount = (n: number) => {
    soundEngine.playClick();
    setPlayerCount(n);
    if (
      selectedMode === 'friends' &&
      friendsSubmode === 'online' &&
      isSupabaseConfigured &&
      onlineRoomRef.current?.isHost &&
      onlinePlayersRef.current.length <= 1 &&
      onlineRoomRef.current.maxPlayers !== n
    ) {
      showToast(`Room set to ${n} players — share new code`);
      void ensureOnlineRoomCreated(n);
    }
  };

  const handleQuickStart = () => {
    soundEngine.playClick();
    setIsMatching(true);
    window.setTimeout(() => {
      setIsMatching(false);
      startNewMatch(selectedMode, playerCount, stakeMultiplier, false, true);
    }, 650);
  };

  const handleJoinCodeSubmit = async () => {
    setRoomError(null);
    const code = joinInputCode.trim().toUpperCase();
    if (code.length !== 6) {
      setRoomError('Enter a valid 6-character room code.');
      return;
    }
    if (!isSupabaseConfigured) {
      setRoomCode(code);
      setJoinInputCode('');
      showToast(`Joined local preview room ${code}`);
      return;
    }
    if (isSupabaseConfigured && onlineRoomRef.current?.code.toUpperCase() === code) {
      setJoinInputCode('');
      setRoomError(
        `You are already in room ${code}. Open on a second phone or Incognito tab to add another player.`,
      );
      return;
    }
    try {
      const res = await joinOnlineRoomByCode(code, {
        username: profile.username,
        avatarKey: profile.avatarKey,
      });
      if (res) {
        const authUserId = await getCurrentAuthUserId();
        const isRejoinSelfRoom = res.seat_index === 0;
        const joined: ActiveOnlineRoom = {
          roomId: res.room_id,
          code: res.code,
          mySeat: res.seat_index,
          isHost: res.seat_index === 0,
          maxPlayers: playerCount,
          userId: authUserId,
        };
        setOnlineRoom(joined);
        onlineRoomRef.current = joined;
        setRoomCode(res.code);
        setViewerSeat(res.seat_index);
        setJoinInputCode('');
        if (isRejoinSelfRoom) {
          setRoomError(
            `You are already the host of ${res.code}. To test 2 players, use a second phone or Incognito tab.`,
          );
        } else {
          showToast(`Joined room ${res.code}`);
        }
        const snap = await fetchRoomSnapshot(res.room_id);
        if (snap) {
          setOnlinePlayers(snap.players);
          if (snap.room) {
            setOnlineRoom((prev) => (prev ? { ...prev, maxPlayers: snap.room!.max_players } : prev));
          }
          if (snap.latestMatch && snap.room?.status === 'playing') {
            await syncOnlineMatch(snap.latestMatch.id, snap.players, snap.latestMatch);
          }
        }
        window.setTimeout(() => {
          realtimeRef.current?.broadcastStatePing();
        }, 250);
      }
    } catch (err) {
      setRoomError(formatSupabaseError(err, 'Unable to join room.'));
    }
  };

  const handleStartFriendsMatch = async () => {
    soundEngine.playClick();
    if (friendsSubmode === 'online' && isSupabaseConfigured) {
      if (!onlineRoom) {
        setRoomError('Create or join an online room first.');
        return;
      }
      if (!onlineRoom.isHost) {
        setRoomError('Only the host can start the match.');
        return;
      }
      if (onlinePlayers.length < 2) {
        setRoomError('Need at least 2 joined players to start.');
        return;
      }
      setRoomError(null);
      setIsStartingOnline(true);
      try {
        const matchId = await startOnlineMatch(onlineRoom.roomId, false);
        realtimeRef.current?.broadcastStatePing();
        await syncOnlineMatch(matchId, onlinePlayers);
      } catch (err) {
        setRoomError(formatSupabaseError(err, 'Unable to start online match.'));
      } finally {
        setIsStartingOnline(false);
      }
      return;
    }

    startNewMatch('friends', playerCount, 1, friendsSubmode === 'passplay', fillWithBots);
  };

  const handleKickPlayer = async (seatIndex: number) => {
    const room = onlineRoomRef.current;
    if (!room || !room.isHost) return;
    soundEngine.playClick();
    setRoomError(null);
    try {
      await kickOnlinePlayer(room.roomId, seatIndex);
      realtimeRef.current?.broadcastStatePing();
      await syncWaitingRoom();
      showToast('Player removed');
    } catch (err) {
      setRoomError(formatSupabaseError(err, 'Unable to remove player.'));
    }
  };

  const handleToggleCard = (cardId: string) => {
    setSelectedCardIds((prev) => {
      const exists = prev.includes(cardId);
      soundEngine.playCardSelect(!exists);
      return exists ? prev.filter((id) => id !== cardId) : [...prev, cardId];
    });
  };

  const handleThrowItem = (targetSeat: number, item: ThrowableId) => {
    if (!match) return;
    const fromAngle = getSeatAngleRad(viewerSeat, viewerSeat, match.players.length);
    const toAngle = getSeatAngleRad(targetSeat, viewerSeat, match.players.length);
    soundEngine.playThrowableWhoosh();
    sceneRef.current?.launchThrowable(fromAngle, toAngle, item);
    realtimeRef.current?.broadcastThrow(viewerSeat, targetSeat, item);
    window.setTimeout(() => soundEngine.playThrowableImpact(), 580);
  };

  const handleSendQuickChat = (phrase: string) => {
    soundEngine.playChatPop();
    pushSpeech(viewerSeat, phrase, 'normal', 2600);
    realtimeRef.current?.broadcastQuickChat(viewerSeat, phrase);
  };

  const handleToggleMuteSeat = (seatIndex: number) => {
    setMatch((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        players: prev.players.map((p, idx) =>
          idx === seatIndex ? { ...p, muted: !p.muted } : p,
        ),
      };
    });
  };

  const handleBonusCoins = () => {
    soundEngine.playCoinClink();
    setProfile((prev) => ({ ...prev, coins: prev.coins + 250 }));
    showToast('+250 bonus coins added');
  };

  const podium = useMemo(() => (match ? buildPodium(match) : []), [match]);

  const cameraMode: SceneCameraMode =
    screen === 'lobby'
      ? 'lobby'
      : screen === 'room'
        ? 'room'
        : screen === 'results'
          ? 'victory'
          : 'playing';

  const activeSeatAngleRad = match
    ? getSeatAngleRad(match.turnSeat, viewerSeat, match.players.length)
    : 0;

  const challengeWindowTotalMs = match?.lastPlayPublic?.isFinalMove
    ? match.config.finalMoveWindowMs
    : match?.config.challengeWindowMs ?? 4500;

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* Persistent Full-Bleed Three.js Sunlit 3D Globe World */}
      <GlobeScene
        ref={sceneRef}
        cameraMode={cameraMode}
        topDownView={topDownView}
        pileCount={match?.pile.length ?? 0}
        activeSeatAngleRad={activeSeatAngleRad}
        isChallengeWindow={match?.phase === 'challenge_window'}
      />

      {/* Screen 1: Sunlit 3D Globe Lobby */}
      {screen === 'lobby' && (
        <LobbyScreen
          profile={profile}
          onSelectMode={handleSelectMode}
          onOpenProfile={() => setActiveModal('profile')}
          onOpenRules={() => setActiveModal('rules')}
          onOpenRanks={() => setActiveModal('ranks')}
          onOpenSettings={() => setActiveModal('settings')}
          onToggleSound={() => setProfile((p) => ({ ...p, soundEnabled: !p.soundEnabled }))}
          onBonusCoins={handleBonusCoins}
        />
      )}

      {/* Screen 2: Stakes & Matchmaking / Friends Room */}
      {screen === 'room' && (
        <RoomScreen
          modeId={selectedMode}
          profile={profile}
          roomCode={roomCode}
          stakeMultiplier={stakeMultiplier}
          playerCount={playerCount}
          fillWithBots={fillWithBots}
          friendsSubmode={friendsSubmode}
          isMatching={isMatching}
          joinInputCode={joinInputCode}
          roomError={roomError}
          onlinePlayers={onlinePlayers}
          isOnlineHost={onlineRoom?.isHost ?? true}
          isCreatingRoom={isCreatingOnlineRoom}
          isStartingOnline={isStartingOnline}
          onlineMaxPlayers={onlineRoom?.maxPlayers}
          onlineMySeat={onlineRoom?.mySeat ?? null}
          onRetryCreateRoom={() => void ensureOnlineRoomCreated(playerCount)}
          onKickPlayer={(seat) => void handleKickPlayer(seat)}
          onChangeStake={(m) => {
            soundEngine.playClick();
            setStakeMultiplier(m);
          }}
          onChangePlayerCount={handleChangePlayerCount}
          onToggleFillBots={() => {
            soundEngine.playClick();
            setFillWithBots((v) => !v);
          }}
          onChangeFriendsSubmode={handleChangeFriendsSubmode}
          onChangeJoinCode={setJoinInputCode}
          onJoinCodeSubmit={handleJoinCodeSubmit}
          onBack={() => {
            soundEngine.playClick();
            clearOnlineState();
            setScreen('lobby');
          }}
          onOpenRules={() => setActiveModal('rules')}
          onQuickStart={handleQuickStart}
          onStartMatch={() => void handleStartFriendsMatch()}
        />
      )}

      {/* Screen 3: Live 3D Globe Tabletop */}
      {screen === 'playing' && match && (
        <TabletopHud
          match={match}
          viewerSeat={viewerSeat}
          selectedCardIds={selectedCardIds}
          elapsedMs={elapsedMs}
          challengeTimeLeftMs={challengeTimeLeftMs}
          challengeWindowTotalMs={challengeWindowTotalMs}
          topDownView={topDownView}
          soundEnabled={profile.soundEnabled}
          sortBy={sortBy}
          speeches={speeches}
          showPrivacyCurtain={showPrivacyCurtain}
          privacyNextPlayerName={match.players[viewerSeat]?.name ?? 'Player'}
          onToggleCard={handleToggleCard}
          onPlaySelected={() => executePlay(viewerSeat, selectedCardIds)}
          onCallBluff={() => executeChallenge(viewerSeat)}
          onLetPass={() => executePass(viewerSeat)}
          onToggleCamera={() => {
            soundEngine.playClick();
            setTopDownView((v) => !v);
          }}
          onToggleSound={() => setProfile((p) => ({ ...p, soundEnabled: !p.soundEnabled }))}
          onToggleSort={() => {
            soundEngine.playClick();
            setSortBy((s) => (s === 'rank' ? 'suit' : 'rank'));
          }}
          onOpenRules={() => setActiveModal('rules')}
          onLeaveMatch={() => {
            soundEngine.playClick();
            clearOnlineState();
            setMatch(null);
            setScreen('lobby');
          }}
          onSendQuickChat={handleSendQuickChat}
          onThrowItem={handleThrowItem}
          onToggleMuteSeat={handleToggleMuteSeat}
          onDismissCurtain={() => setShowPrivacyCurtain(false)}
        />
      )}

      {/* Screen 4: Victory Splash & Tournament Results Podium */}
      {screen === 'results' && match && (
        <ResultsModal
          podium={podium}
          viewerSeat={isOnlineMatch ? viewerSeat : 0}
          likedPlayerIds={profile.likedPlayerIds}
          friendNames={profile.friendNames}
          onToggleLike={(playerId) => {
            soundEngine.playClick();
            setProfile((prev) => ({
              ...prev,
              likedPlayerIds: prev.likedPlayerIds.includes(playerId)
                ? prev.likedPlayerIds.filter((id) => id !== playerId)
                : [...prev.likedPlayerIds, playerId],
            }));
          }}
          onAddFriend={(name) => {
            soundEngine.playCoinClink();
            setProfile((prev) => ({
              ...prev,
              friendNames: prev.friendNames.includes(name) ? prev.friendNames : [...prev.friendNames, name],
            }));
            showToast(`${name} added to friends`);
          }}
          onPlayAgain={() => {
            soundEngine.playClick();
            if (isOnlineMatch) {
              clearOnlineState();
              setMatch(null);
              setSelectedMode('friends');
              setFriendsSubmode('online');
              setScreen('room');
              void ensureOnlineRoomCreated(playerCount);
            } else {
              startNewMatch(
                match.modeId,
                match.players.length,
                match.stakeMultiplier,
                isPassAndPlayMultiHuman,
                fillWithBots,
              );
            }
          }}
          onBackToLobby={() => {
            soundEngine.playClick();
            clearOnlineState();
            setMatch(null);
            setScreen('lobby');
          }}
        />
      )}

      {/* Shared Arcade Modals */}
      {activeModal === 'rules' && <RulesModal onClose={() => setActiveModal('none')} />}
      {activeModal === 'profile' && (
        <ProfileModal
          profile={profile}
          onUpdate={(patch) => setProfile((p) => ({ ...p, ...patch }))}
          onClose={() => setActiveModal('none')}
        />
      )}
      {activeModal === 'ranks' && (
        <RanksModal profile={profile} onClose={() => setActiveModal('none')} />
      )}
      {activeModal === 'settings' && (
        <SettingsModal
          profile={profile}
          onToggleSound={() => setProfile((p) => ({ ...p, soundEnabled: !p.soundEnabled }))}
          onResetStats={() => setProfile(getDefaultProfile())}
          onClose={() => setActiveModal('none')}
        />
      )}

      {/* Subtle Floating Toast */}
      {toastMsg && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 pointer-events-none max-w-[92vw]">
          <div className="animate-pop-in gloss-pill rounded-2xl px-4 py-2 font-display font-bold text-xs sm:text-sm text-amber-200 text-center">
            {toastMsg}
          </div>
        </div>
      )}
    </div>
  );
}
