import {
    Card,
    GameState,
    NumberValue,
    Player,
    PlayerRoundState,
    PlayerStatus,
  } from "./types";
  import { newShuffledDeck } from "./deck";
  
  function uid(prefix = "id") {
    return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now()}`;
  }
  
  function emptyRoundState(): PlayerRoundState {
    return {
      numberValues: [],
      modifiers: { x2: false, plus: [] },
      hasSecondChance: false,
    };
  }
  
  export function createNewGame(playerNames: string[], seed = Date.now()): GameState {
    const players: Player[] = playerNames.map((name) => ({
      id: uid("p"),
      name,
      totalScore: 0,
      status: "active",
      round: emptyRoundState(),
      sevenAchievedThisRound: false,
    }));
  
    return {
      targetScore: 200,
      roundNumber: 1,
      deck: newShuffledDeck(seed),
      discard: [],
      players,
      currentPlayerIndex: 0,
      pendingSecondChanceTransfer: null,
      pendingForcedFlips: null,
      winnerPlayerIds: [],
      log: [{ id: uid("log"), text: `Game start: first to 200 wins.` }],
    };
  }
  
  function addLog(state: GameState, text: string): GameState {
    return { ...state, log: [{ id: uid("log"), text }, ...state.log].slice(0, 50) };
  }
  
  function isActive(status: PlayerStatus) {
    return status === "active";
  }
  
  function activePlayerIndices(state: GameState): number[] {
    const res: number[] = [];
    state.players.forEach((p, i) => {
      if (p.status === "active") res.push(i);
    });
    return res;
  }
  
  function advanceTurn(state: GameState): GameState {
    const n = state.players.length;
    if (n === 0) return state;
  
    // If round ended, don't advance
    if (activePlayerIndices(state).length === 0) return state;
  
    let idx = state.currentPlayerIndex;
    for (let step = 0; step < n; step++) {
      idx = (idx + 1) % n;
      if (state.players[idx].status === "active") {
        return { ...state, currentPlayerIndex: idx };
      }
    }
    return state;
  }
  
  function drawCard(state: GameState): { state: GameState; card: Card | null } {
    if (state.deck.length === 0) {
      // In your rules, you shuffle all cards back each round, so deck should last.
      // But just in case: recycle discard.
      const recycled = [...state.discard];
      const reshuffled = newShuffledDeck(Date.now());
      // Note: this fallback isn't "perfectly preserving cards" if discard existed,
      // but keeps the app robust. If you prefer strict behavior, remove this.
      const nextState = { ...state, deck: reshuffled, discard: [] };
      return drawCard(nextState);
    }
    const [top, ...rest] = state.deck;
    return { state: { ...state, deck: rest }, card: top };
  }
  
  export function canCurrentPlayerAct(state: GameState): boolean {
    if (state.winnerPlayerIds.length > 0) return false;
    if (state.pendingSecondChanceTransfer) return false;
    if (state.pendingForcedFlips) return false;
  
    const p = state.players[state.currentPlayerIndex];
    return p?.status === "active";
  }
  
  function bankRoundPoints(player: Player): number {
    if (player.status === "busted") return 0;
  
    const sumNumbers = player.round.numberValues.reduce<number>((a, b) => a + b, 0);
    let total = sumNumbers;
  
    if (player.round.modifiers.x2) total *= 2;
  
    const plusSum = player.round.modifiers.plus.reduce<number>((a, b) => a + b, 0);

    total += plusSum;
  
    if (player.sevenAchievedThisRound) total += 15;
  
    return total;
  }
  
  function setPlayer(state: GameState, idx: number, player: Player): GameState {
    const players = [...state.players];
    players[idx] = player;
    return { ...state, players };
  }
  
  function endRoundIfNeeded(state: GameState): GameState {
  const activeCount = activePlayerIndices(state).length;
  if (activeCount > 0) return state;

  // Round ended — decide winner(s) BEFORE starting a new round.
  const withWinners = finalizeWinnersIfAny(state);
  if (withWinners.winnerPlayerIds.length > 0) {
    // Game over — do not start a new round.
    return withWinners;
  }

  // Otherwise start the next round as before...
  const clearedPlayers: Player[] = state.players.map((p) => ({
    ...p,
    round: emptyRoundState(),
    status: "active",
    sevenAchievedThisRound: false,
  }));

  const next = addLog(
    {
      ...state,
      roundNumber: state.roundNumber + 1,
      players: clearedPlayers,
      currentPlayerIndex: 0,
      pendingSecondChanceTransfer: null,
      pendingForcedFlips: null,
      discard: [],
      deck: newShuffledDeck(Date.now()),
    },
    `Round ${state.roundNumber} ended. Starting round ${state.roundNumber + 1}.`
  );

  return next;
}
  
  function applyNumberCard(state: GameState, idx: number, value: NumberValue): GameState {
    let p = state.players[idx];
  
    // Duplicate = bust unless second chance
    if (p.round.numberValues.includes(value)) {
      if (p.round.hasSecondChance) {
        // Discard second chance and duplicate number
        p = {
          ...p,
          round: { ...p.round, hasSecondChance: false },
        };
        state = addLog(state, `${p.name} used Second Chance to avoid a duplicate ${value}.`);
        // Duplicate number card is discarded implicitly (not tracked as physical pile)
        return setPlayer(state, idx, p);
      } else {
        p = { ...p, status: "busted" };
        state = addLog(state, `${p.name} busted by flipping a duplicate ${value}.`);
        return setPlayer(state, idx, p);
      }
    }
  
    // Add unique number
    const newNums = [...p.round.numberValues, value];
    p = {
      ...p,
      round: { ...p.round, numberValues: newNums },
    };
    state = addLog(state, `${p.name} flipped ${value}.`);
  
    // If reached 7 number cards, lock and bank immediately with +15
    if (newNums.length >= 7) {
      p = { ...p, status: "sevenLocked", sevenAchievedThisRound: true };
      const earned = bankRoundPoints(p);
      p = { ...p, totalScore: p.totalScore + earned };
      state = addLog(state, `${p.name} reached 7 numbers and banked ${earned} (+15 bonus).`);
      state = setPlayer(state, idx, p);
      state = advanceTurn(state);
      return endRoundIfNeeded(state);
    }
  
    return setPlayer(state, idx, p);
  }
  
  function applyModifierCard(state: GameState, idx: number, mod: string): GameState {
    let p = state.players[idx];
  
    if (mod === "x2") {
      p = { ...p, round: { ...p.round, modifiers: { ...p.round.modifiers, x2: true } } };
      state = addLog(state, `${p.name} got x2.`);
      return setPlayer(state, idx, p);
    }
  
    // plus cards
    const plusVal = parseInt(mod.replace("+", ""), 10);
    p = {
      ...p,
      round: {
        ...p.round,
        modifiers: { ...p.round.modifiers, plus: [...p.round.modifiers.plus, plusVal] },
      },
    };
    state = addLog(state, `${p.name} got ${mod}.`);
    return setPlayer(state, idx, p);
  }
  
  function resolveFreeze(state: GameState, idx: number): GameState {
    let p = state.players[idx];
  
    const earned = bankRoundPoints(p);
    p = { ...p, totalScore: p.totalScore + earned, status: "frozen" };
  
    state = addLog(state, `Freeze! ${p.name} banked ${earned} and is out for the round.`);
    state = setPlayer(state, idx, p);
    state = advanceTurn(state);
    return endRoundIfNeeded(state);
  }
  
  function resolveSecondChanceDraw(state: GameState, idx: number): GameState {
    const p = state.players[idx];
  
    if (!p.round.hasSecondChance) {
      const nextP: Player = { ...p, round: { ...p.round, hasSecondChance: true } };
      state = addLog(state, `${p.name} received Second Chance.`);
      return setPlayer(state, idx, nextP);
    }
  
    // Already has one: attempt to transfer
    const eligible = state.players
      .filter((pl) => pl.status === "active" && !pl.round.hasSecondChance && pl.id !== p.id)
      .map((pl) => pl.id);
  
    if (eligible.length === 0) {
      return addLog(state, `${p.name} drew Second Chance, but no eligible player exists. Discarded.`);
    }
  
    return addLog(
      {
        ...state,
        pendingSecondChanceTransfer: { fromPlayerId: p.id, eligibleRecipientIds: eligible },
      },
      `${p.name} must give Second Chance to another active player.`
    );
  }
  
  function startFlipThree(state: GameState, idx: number): GameState {
    const p = state.players[idx];
    state = addLog(state, `${p.name} drew Flip Three and must take 3 cards (unless stopped early).`);
    return { ...state, pendingForcedFlips: { playerId: p.id, remaining: 3 } };
  }
  
  function applyActionCard(state: GameState, idx: number, action: string): GameState {
    if (action === "freeze") return resolveFreeze(state, idx);
    if (action === "flipThree") return startFlipThree(state, idx);
    if (action === "secondChance") return resolveSecondChanceDraw(state, idx);
    return state;
  }
  
  function applyDrawnCard(state: GameState, idx: number, card: Card): GameState {
    if (card.kind === "number") return applyNumberCard(state, idx, card.value);
    if (card.kind === "modifier") return applyModifierCard(state, idx, card.mod);
    return applyActionCard(state, idx, card.action);
  }

  function finalizeWinnersIfAny(state: GameState): GameState {
  if (state.winnerPlayerIds.length > 0) return state;

  const candidates = state.players.filter((p) => p.totalScore >= state.targetScore);
  if (candidates.length === 0) return state;

  const maxScore = Math.max(...candidates.map((p) => p.totalScore));
  const winners = candidates.filter((p) => p.totalScore === maxScore);

  const winnerIds = winners.map((p) => p.id);

  if (winners.length === 1) {
    return addLog(
      { ...state, winnerPlayerIds: winnerIds },
      `${winners[0].name} wins with ${maxScore} points!`
    );
  }

  return addLog(
    { ...state, winnerPlayerIds: winnerIds },
    `Tie! ${winners.map((w) => w.name).join(" & ")} win with ${maxScore} points!`
  );
}

  
export function hit(state: GameState): GameState {
  if (!canCurrentPlayerAct(state)) return state;

  const idxBefore = state.currentPlayerIndex;
  const p = state.players[idxBefore];
  if (!p || p.status !== "active") return state;

  let { state: s2, card } = drawCard(state);
  if (!card) return state;

  s2 = addLog(s2, `${p.name} hits.`);
  s2 = applyDrawnCard(s2, idxBefore, card);

  // If Flip Three started, DO NOT advance turn here.
  // tickForcedFlips will advance exactly once when the forced sequence ends.
  if (s2.pendingForcedFlips && s2.pendingForcedFlips.playerId === p.id) {
    return endRoundIfNeeded(s2);
  }

  // Otherwise: if the current player became inactive and we are still on them, advance.
  const sameTurn = s2.currentPlayerIndex === idxBefore;
  const stillHasActivePlayers = activePlayerIndices(s2).length > 0;
  const playerAfter = s2.players[idxBefore];

  if (sameTurn && stillHasActivePlayers && playerAfter && playerAfter.status !== "active") {
    s2 = advanceTurn(s2);
  }

  // If they stayed active and we're still on them, their action is done -> advance.
  const playerAfter2 = s2.players[idxBefore];
  if (sameTurn && playerAfter2 && playerAfter2.status === "active") {
    s2 = advanceTurn(s2);
  }

  return endRoundIfNeeded(s2);
}

  export function stay(state: GameState): GameState {
    if (!canCurrentPlayerAct(state)) return state;
  
    const idx = state.currentPlayerIndex;
    let p = state.players[idx];
    if (!p || p.status !== "active") return state;
  
    const earned = bankRoundPoints(p);
    p = { ...p, totalScore: p.totalScore + earned, status: "stayed" };
  
    state = addLog(state, `${p.name} stays and banked ${earned}.`);
    state = setPlayer(state, idx, p);
    state = advanceTurn(state);
    return endRoundIfNeeded(state);
  }
  
  export function resolveSecondChanceTransfer(
    state: GameState,
    recipientPlayerId: string
  ): GameState {
    const pending = state.pendingSecondChanceTransfer;
    if (!pending) return state;
  
    if (!pending.eligibleRecipientIds.includes(recipientPlayerId)) return state;
  
    const fromIdx = state.players.findIndex((p) => p.id === pending.fromPlayerId);
    const toIdx = state.players.findIndex((p) => p.id === recipientPlayerId);
    if (toIdx < 0) return state;
  
    const toP = state.players[toIdx];
    if (toP.status !== "active" || toP.round.hasSecondChance) return state;
  
    const updatedTo: Player = { ...toP, round: { ...toP.round, hasSecondChance: true } };
  
    state = addLog(
      { ...state, pendingSecondChanceTransfer: null },
      `Second Chance given to ${toP.name}.`
    );
    state = setPlayer(state, toIdx, updatedTo);
    return state;
  }
  
export function tickForcedFlips(state: GameState): GameState {
  const pending = state.pendingForcedFlips;
  if (!pending) return state;

  const idx = state.players.findIndex((p) => p.id === pending.playerId);
  if (idx < 0) return { ...state, pendingForcedFlips: null };

  const p = state.players[idx];

  // If player is no longer active, stop forced flips
  if (p.status !== "active") {
    return { ...state, pendingForcedFlips: null };
  }

  // Draw one forced card
  let { state: s2, card } = drawCard(state);
  if (!card) return { ...state, pendingForcedFlips: null };

  s2 = addLog(s2, `Flip Three: ${p.name} must take a card.`);
  s2 = applyDrawnCard(s2, idx, card);

  const after = s2.players[idx];

  // If the forced card ended the player's round (bust/freeze/sevenLocked),
  // stop Flip Three immediately and advance turn ONLY if we are still on them.
  if (after.status !== "active") {
    const playerId = pending.playerId;
    s2 = { ...s2, pendingForcedFlips: null };

    const stillOnSamePlayer = s2.players[s2.currentPlayerIndex]?.id === playerId;
    if (stillOnSamePlayer) {
      s2 = advanceTurn(s2);
    }

    return endRoundIfNeeded(s2);
  }

  // Player is still active: decrement remaining forced flips
  const remaining = pending.remaining - 1;

  if (remaining <= 0) {
    const playerId = pending.playerId;
    s2 = { ...s2, pendingForcedFlips: null };

    const stillOnSamePlayer = s2.players[s2.currentPlayerIndex]?.id === playerId;
    if (stillOnSamePlayer) {
      s2 = advanceTurn(s2);
    }

    return endRoundIfNeeded(s2);
  }

  // Continue Flip Three sequence
  return { ...s2, pendingForcedFlips: { ...pending, remaining } };
}

  