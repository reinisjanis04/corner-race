// src/ReplayViewer.jsx (v4)
import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import "./Board.css";
import "./ReplayViewer.css";
import { cloneBoard, coordToAlgebraic, getInitialBoardForRulesVersion } from "./gameUtils";

const BOARD_SIZE = 8;

function safeJson(x) {
  if (x == null) return null;
  if (typeof x === "string") {
    try { return JSON.parse(x); } catch { return null; }
  }
  return x;
}

function findPiece(board, pieceId) {
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const p = board[r][c];
      if (p && p.id === pieceId) return [r, c];
    }
  }
  return null;
}

function movePiece(board, fromRC, toRC) {
  const [fr, fc] = fromRC;
  const [tr, tc] = toRC;
  const piece = board[fr]?.[fc];
  if (!piece) return board;
  board[tr][tc] = piece;
  board[fr][fc] = null;
  return board;
}

function applyOneMove(board, m) {
  const byId = m.pieceId ? findPiece(board, m.pieceId) : null;
  const start = byId || m.from;
  if (!start) return board;

  if (m.type === "jump") {
    const path = Array.isArray(m.path) && m.path.length ? m.path : (m.to ? [m.to] : []);
    let cur = start;
    for (const landing of path) {
      board = movePiece(board, cur, landing);
      cur = landing;
    }
    return board;
  }

  if (!m.to) return board;
  return movePiece(board, start, m.to);
}

function formatMoveLine(m) {
  const from = m.from ? coordToAlgebraic(m.from) : "?";
  const to = m.to ? coordToAlgebraic(m.to) : "?";
  const kind = m.type === "king" ? "step" : "jump";
  return `${m.color} ${m.pieceId} ${from} → ${to} (${kind})`;
}

export default function ReplayViewer({ replayId, onBack }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [replay, setReplay] = useState(null);

  const [ply, setPly] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      setReplay(null);
      setPly(0);
      setPlaying(false);

      try {
        const { data, error: qErr } = await supabase
          .from("replays")
          .select("id, created_at, rules_version, moves")
          .eq("id", replayId)
          .single();

        if (qErr) throw qErr;

        const parsedMoves = safeJson(data.moves) || [];
        const maybeOldInit = safeJson(data.initial_board);

        const initBoard =
          (maybeOldInit && Array.isArray(maybeOldInit) && maybeOldInit.length === BOARD_SIZE)
            ? maybeOldInit
            : getInitialBoardForRulesVersion(data.rules_version ?? 1);

        const fixed = {
          ...data,
          initial_board: initBoard,
          moves: parsedMoves,
        };

        if (!cancelled) setReplay(fixed);
      } catch (e) {
        if (!cancelled) setError(e?.message || "Failed to load replay.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    if (replayId) load();
    else { setLoading(false); setError("Missing replay id."); }

    return () => { cancelled = true; };
  }, [replayId]);

  const totalMoves = replay?.moves?.length || 0;

  const board = useMemo(() => {
    if (!replay?.initial_board) return null;
    const b = cloneBoard(replay.initial_board);
    const n = Math.min(ply, totalMoves);
    for (let i = 0; i < n; i++) applyOneMove(b, replay.moves[i]);
    return b;
  }, [replay, ply, totalMoves]);

  useEffect(() => {
    if (!playing) return;

    const t = setInterval(() => {
      setPly((p) => {
        const next = Math.min(p + 1, totalMoves);
        if (next >= totalMoves) setPlaying(false);
        return next;
      });
    }, 650);

    return () => clearInterval(t);
  }, [playing, totalMoves]);

  function goStart() { setPlaying(false); setPly(0); }
  function goEnd() { setPlaying(false); setPly(totalMoves); }
  function stepBack() { setPlaying(false); setPly((p) => Math.max(0, p - 1)); }
  function stepForward() { setPlaying(false); setPly((p) => Math.min(totalMoves, p + 1)); }
  function togglePlay() {
    if (!replay) return;
    if (ply >= totalMoves) setPly(0);
    setPlaying((v) => !v);
  }

  if (loading) return <div style={{ padding: 18 }}>Loading replay…</div>;
  if (error) return <div style={{ padding: 18, color: "#ffb4b4" }}>{error}</div>;
  if (!replay || !board) return <div style={{ padding: 18 }}>No replay.</div>;

  const d = new Date(replay.created_at);
  const nice =
    `${String(d.getDate()).padStart(2, "0")}.` +
    `${String(d.getMonth() + 1).padStart(2, "0")}.` +
    `${d.getFullYear()} ` +
    `${String(d.getHours()).padStart(2, "0")}:` +
    `${String(d.getMinutes()).padStart(2, "0")}:` +
    `${String(d.getSeconds()).padStart(2, "0")}`;

  return (
    <div className="replay-page">
      <div className="replay-header">
        <button className="back-btn" onClick={onBack}>Back</button>
        <div className="replay-header-title">
          Replaying a game which was played on: {nice}
        </div>
      </div>

      {/* ✅ Alpha layout/classes applied to Beta (no logic changes) */}
      <div className="replay-layout">
        <div className="replay-board-col">
          <div className="board">
            {board.flatMap((row, r) => row.map((cell, c) => {
              const isLight = (r + c) % 2 === 0;
              return (
                <div key={`${r}-${c}`} className={`cell ${isLight ? "light" : "dark"}`}>
                  {cell ? <div className={`piece ${cell.color === "white" ? "white" : "black"}`} /> : null}
                </div>
              );
            }))}
          </div>
        </div>

        <div className="replay-side-col">
          <div className="info-card">
            <div className="info-title">Replay</div>
            <div style={{ color: "#111", fontWeight: 700 }}>Move: {ply} / {totalMoves}</div>
            <div style={{ color: "#111", marginTop: 8, display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button onClick={goStart} disabled={!totalMoves}>{"<<"}</button>
              <button onClick={stepBack} disabled={!totalMoves}>{"<"}</button>
              <button onClick={togglePlay} disabled={!totalMoves}>{playing ? "Pause" : "Play"}</button>
              <button onClick={stepForward} disabled={!totalMoves}>{">"}</button>
              <button onClick={goEnd} disabled={!totalMoves}>{">>"}</button>
            </div>
          </div>

          <div className="info-card">
            <div className="info-title">Move list</div>
            <div className="moves-list">
              {totalMoves === 0 ? (
                <div className="muted">No moves in replay</div>
              ) : (
                <ol>
                  {replay.moves.map((m, i) => (
                    <li key={i} style={{ fontWeight: i + 1 === ply ? 800 : 400 }}>
                      {formatMoveLine(m)}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}