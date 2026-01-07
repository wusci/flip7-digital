import { Card, NumberValue } from "./types";

function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: T[], seed: number): T[] {
  const rng = mulberry32(seed);
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function buildDeck(): Card[] {
  const deck: Card[] = [];

  // One copy of 0 (worth 0 points)
  deck.push({ kind: "number", value: 0 });

  // For 1..12, copies equal to value
  for (let v = 1 as NumberValue; v <= 12; v = (v + 1) as NumberValue) {
    for (let i = 0; i < v; i++) {
      deck.push({ kind: "number", value: v });
    }
  }

  // Score modifiers (one copy each)
  deck.push({ kind: "modifier", mod: "x2" });
  deck.push({ kind: "modifier", mod: "+2" });
  deck.push({ kind: "modifier", mod: "+4" });
  deck.push({ kind: "modifier", mod: "+6" });
  deck.push({ kind: "modifier", mod: "+8" });
  deck.push({ kind: "modifier", mod: "+10" });

  // Action cards (three copies each)
  for (let i = 0; i < 3; i++) deck.push({ kind: "action", action: "freeze" });
  for (let i = 0; i < 3; i++) deck.push({ kind: "action", action: "flipThree" });
  for (let i = 0; i < 3; i++) deck.push({ kind: "action", action: "secondChance" });

  return deck;
}

export function newShuffledDeck(seed: number): Card[] {
  return shuffle(buildDeck(), seed);
}
