export type NumberValue = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export type ModifierKind = "x2" | "+2" | "+4" | "+6" | "+8" | "+10";
export type ActionKind = "freeze" | "flipThree" | "secondChance";

export type Card =
  | { kind: "number"; value: NumberValue }
  | { kind: "modifier"; mod: ModifierKind }
  | { kind: "action"; action: ActionKind };

export type PlayerStatus = "active" | "stayed" | "busted" | "frozen" | "sevenLocked";

export type PlayerRoundState = {
  numberValues: NumberValue[]; // unique values only (duplicates trigger bust unless second chance)
  modifiers: {
    x2: boolean;
    plus: number[]; // e.g. [2,10]
  };
  hasSecondChance: boolean;
};

export type Player = {
  id: string;
  name: string;
  totalScore: number;
  status: PlayerStatus;
  round: PlayerRoundState;
  sevenAchievedThisRound: boolean; // true iff they hit 7 number cards this round
};

export type PendingSecondChanceTransfer = {
  fromPlayerId: string;
  eligibleRecipientIds: string[];
};

export type PendingForcedFlips = {
  playerId: string;
  remaining: number;
};

export type GameLogEntry = {
  id: string;
  text: string;
};

export type GameState = {
  targetScore: number; // 200
  roundNumber: number;
  deck: Card[];
  discard: Card[];

  players: Player[];
  currentPlayerIndex: number;

  pendingSecondChanceTransfer: PendingSecondChanceTransfer | null;
  pendingForcedFlips: PendingForcedFlips | null;

  winnerPlayerIds: string[];

  log: GameLogEntry[];
};
