"use client";

import { useEffect, useMemo, useState } from "react";
import {
  canCurrentPlayerAct,
  createNewGame,
  hit,
  resolveSecondChanceTransfer,
  stay,
  tickForcedFlips,
} from "@/lib/flip7/engine";
import { GameState } from "@/lib/flip7/types";

function cls(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export default function Page() {
  const [phase, setPhase] = useState<"setup" | "play">("setup");
  const [playerCount, setPlayerCount] = useState<number>(3);
  const [names, setNames] = useState<string[]>(["Player 1", "Player 2", "Player 3"]);
  const [game, setGame] = useState<GameState | null>(null);

  // Keep names array sized correctly
  useEffect(() => {
    setNames((prev) => {
      const next = [...prev];
      while (next.length < playerCount) next.push(`Player ${next.length + 1}`);
      return next.slice(0, playerCount);
    });
  }, [playerCount]);

  // Auto-resolve Flip Three (one card per tick) so UI stays responsive.
  useEffect(() => {
    if (!game) return;
    if (!game.pendingForcedFlips) return;

    const t = setTimeout(() => {
      setGame((g) => (g ? tickForcedFlips(g) : g));
    }, 450);

    return () => clearTimeout(t);
  }, [game]);

  const currentPlayer = useMemo(() => {
    if (!game) return null;
    return game.players[game.currentPlayerIndex] ?? null;
  }, [game]);

  const startGame = () => {
    const cleaned = names.map((n, i) => (n.trim() ? n.trim() : `Player ${i + 1}`));
    setGame(createNewGame(cleaned));
    setPhase("play");
  };

  if (phase === "setup") {
    return (
      <div style={{ maxWidth: 840, margin: "32px auto", padding: 16, fontFamily: "system-ui" }}>
        <h1 style={{ fontSize: 28, fontWeight: 700 }}>Flip 7 (Digital — Pass & Play)</h1>
        <p style={{ marginTop: 8, opacity: 0.8 }}>
          Set player count and names, then pass the device on turns.
        </p>

        <div style={{ marginTop: 20, display: "flex", gap: 16, alignItems: "center" }}>
          <label style={{ fontWeight: 600 }}>Players:</label>
          <input
            type="number"
            min={2}
            max={8}
            value={playerCount}
            onChange={(e) => setPlayerCount(Math.max(2, Math.min(8, Number(e.target.value))))}
            style={{ width: 80, padding: 8, borderRadius: 8, border: "1px solid #ccc" }}
          />
          <span style={{ opacity: 0.7 }}>(2–8)</span>
        </div>

        <div style={{ marginTop: 16, display: "grid", gap: 10 }}>
          {names.map((n, i) => (
            <div key={i} style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <div style={{ width: 90, fontWeight: 600 }}>Player {i + 1}</div>
              <input
                value={n}
                onChange={(e) => {
                  const v = e.target.value;
                  setNames((prev) => prev.map((x, idx) => (idx === i ? v : x)));
                }}
                style={{ flex: 1, padding: 10, borderRadius: 10, border: "1px solid #ccc" }}
              />
            </div>
          ))}
        </div>

        <button
          onClick={startGame}
          style={{
            marginTop: 20,
            padding: "12px 16px",
            borderRadius: 12,
            border: "1px solid #111",
            background: "#111",
            color: "white",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Start Game (First to 200)
        </button>
      </div>
    );
  }

  if (!game) return null;

  const pendingGive = game.pendingSecondChanceTransfer;

  return (
    <div style={{ maxWidth: 1100, margin: "24px auto", padding: 16, fontFamily: "system-ui" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800 }}>Flip 7</h1>
          <div style={{ opacity: 0.8 }}>
            Round {game.roundNumber} • Target {game.targetScore}
          </div>
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <button
            onClick={() => {
              setPhase("setup");
              setGame(null);
            }}
            style={{
              padding: "10px 12px",
              borderRadius: 12,
              border: "1px solid #ccc",
              background: "white",
              cursor: "pointer",
            }}
          >
            New Game
          </button>
        </div>
      </div>

      {/* Winner banner */}
      {game.winnerPlayerIds.length > 0 && (
        <div
          style={{
            marginTop: 16,
            padding: 14,
            borderRadius: 14,
            background: "#111",
            color: "white",
            fontWeight: 800,
          }}
        >
          Winner{game.winnerPlayerIds.length > 1 ? "s" : ""}:{" "}
          {game.players
            .filter((p) => game.winnerPlayerIds.includes(p.id))
            .map((p) => p.name)
            .join(" & ")}
        </div>
      )}

      {/* Main layout */}
      <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "1.2fr 0.8fr", gap: 16 }}>
        {/* Players table */}
        <div
          style={{
            border: "1px solid #e5e5e5",
            borderRadius: 16,
            padding: 14,
            background: "white",
          }}
        >
          <h2 style={{ fontSize: 16, fontWeight: 800, marginBottom: 10 }}>Players</h2>

          <div style={{ display: "grid", gap: 10 }}>
            {game.players.map((p, i) => {
              const isTurn =
              i === game.currentPlayerIndex &&
              p.status === "active" &&
              game.winnerPlayerIds.length === 0;
              const roundSum = p.round.numberValues.reduce<number>((a, b) => a + b, 0);
              const plusSum = p.round.modifiers.plus.reduce<number>((a, b) => a + b, 0);              
              const preview =
                (p.round.modifiers.x2 ? roundSum * 2 : roundSum) + plusSum + (p.sevenAchievedThisRound ? 15 : 0);

              return (
                <div
                  key={p.id}
                  style={{
                    padding: 12,
                    borderRadius: 14,
                    border: "1px solid #eee",
                    background: isTurn ? "#f5f5ff" : "white",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                    <div>
                      <div style={{ fontWeight: 900 }}>
                        {p.name}{" "}
                        {isTurn && <span style={{ fontSize: 12, opacity: 0.75 }}>(Your turn)</span>}
                      </div>
                      <div style={{ fontSize: 13, opacity: 0.8 }}>
                        Total: <b>{p.totalScore}</b> • Status: <b>{p.status}</b>
                      </div>
                    </div>

                    <div style={{ fontSize: 13, textAlign: "right", opacity: 0.85 }}>
                      Round preview: <b>{p.status === "busted" ? 0 : preview}</b>
                      <div style={{ fontSize: 12, opacity: 0.7 }}>
                        Numbers: {p.round.numberValues.length}/7
                      </div>
                    </div>
                  </div>

                  <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {p.round.numberValues.map((v, idx) => (
                      <span
                        key={`${p.id}_n_${idx}`}
                        style={{
                          padding: "6px 10px",
                          borderRadius: 999,
                          border: "1px solid #ddd",
                          fontWeight: 700,
                          background: "#fafafa",
                        }}
                      >
                        {v}
                      </span>
                    ))}
                    {p.round.modifiers.x2 && (
                      <span
                        style={{
                          padding: "6px 10px",
                          borderRadius: 999,
                          border: "1px solid #ddd",
                          fontWeight: 800,
                          background: "#fff7e6",
                        }}
                      >
                        x2
                      </span>
                    )}
                    {p.round.modifiers.plus.map((pv, idx) => (
                      <span
                        key={`${p.id}_plus_${idx}`}
                        style={{
                          padding: "6px 10px",
                          borderRadius: 999,
                          border: "1px solid #ddd",
                          fontWeight: 800,
                          background: "#e9fff1",
                        }}
                      >
                        +{pv}
                      </span>
                    ))}
                    {p.round.hasSecondChance && (
                      <span
                        style={{
                          padding: "6px 10px",
                          borderRadius: 999,
                          border: "1px solid #ddd",
                          fontWeight: 800,
                          background: "#e8f1ff",
                        }}
                      >
                        Second Chance
                      </span>
                    )}
                    {p.sevenAchievedThisRound && (
                      <span
                        style={{
                          padding: "6px 10px",
                          borderRadius: 999,
                          border: "1px solid #ddd",
                          fontWeight: 900,
                          background: "#111",
                          color: "white",
                        }}
                      >
                        +15 (7 cards)
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Turn controls */}
          <div style={{ marginTop: 14, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <button
              disabled={!canCurrentPlayerAct(game)}
              onClick={() => setGame((g) => (g ? hit(g) : g))}
              style={{
                padding: "12px 16px",
                borderRadius: 14,
                border: "1px solid #111",
                background: canCurrentPlayerAct(game) ? "#111" : "#bbb",
                color: "white",
                fontWeight: 900,
                cursor: canCurrentPlayerAct(game) ? "pointer" : "not-allowed",
              }}
            >
              Hit
            </button>

            <button
              disabled={!canCurrentPlayerAct(game)}
              onClick={() => setGame((g) => (g ? stay(g) : g))}
              style={{
                padding: "12px 16px",
                borderRadius: 14,
                border: "1px solid #ddd",
                background: canCurrentPlayerAct(game) ? "white" : "#f3f3f3",
                fontWeight: 900,
                cursor: canCurrentPlayerAct(game) ? "pointer" : "not-allowed",
              }}
            >
              Stay
            </button>

            <div style={{ opacity: 0.75, fontSize: 13 }}>
              Deck: <b>{game.deck.length}</b>
              {game.pendingForcedFlips && (
                <>
                  {" "}
                  • Flip Three remaining: <b>{game.pendingForcedFlips.remaining}</b>
                </>
              )}
            </div>
          </div>

          {/* Pending Second Chance transfer */}
          {pendingGive && (
            <div
              style={{
                marginTop: 14,
                padding: 12,
                borderRadius: 14,
                border: "1px solid #ddd",
                background: "#fff",
              }}
            >
              <div style={{ fontWeight: 900, marginBottom: 8 }}>
                Choose who receives Second Chance
              </div>

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {pendingGive.eligibleRecipientIds.map((rid) => {
                  const pl = game.players.find((x) => x.id === rid)!;
                  return (
                    <button
                      key={rid}
                      onClick={() => setGame((g) => (g ? resolveSecondChanceTransfer(g, rid) : g))}
                      style={{
                        padding: "10px 12px",
                        borderRadius: 12,
                        border: "1px solid #111",
                        background: "#111",
                        color: "white",
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      {pl.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Log */}
        <div
          style={{
            border: "1px solid #e5e5e5",
            borderRadius: 16,
            padding: 14,
            background: "white",
            height: "fit-content",
          }}
        >
          <h2 style={{ fontSize: 16, fontWeight: 800, marginBottom: 10 }}>Game Log</h2>
          <div style={{ display: "grid", gap: 8 }}>
            {game.log.map((l) => (
              <div key={l.id} style={{ fontSize: 13, opacity: 0.9, borderBottom: "1px solid #f0f0f0", paddingBottom: 6 }}>
                {l.text}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
