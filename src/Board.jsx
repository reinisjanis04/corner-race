// src/Board.jsx (v7)
import React, { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "./supabase";
import { useAuth } from "./useAuth";
import "./Board.css";
import {
  BOARD_SIZE,
  cloneBoard,
  createInitialBoard,
  inBounds,
  coordToAlgebraic
} from "./gameUtils";

/* ---------- constants & helpers ---------- */
const STORAGE_KEY = "cornerrace_game_v1";
const directions = [
  [-1, 0], [1, 0], [0, -1], [0, 1],
  [-1, -1], [-1, 1], [1, -1], [1, 1],
];

function getKingMoves(board, r, c) {
  return directions
    .map(([dr, dc]) => [r + dr, c + dc])
    .filter(([nr, nc]) => inBounds(nr, nc) && !board[nr][nc]);
}

function getImmediateJumps(board, r, c) {
  const out = [];
  for (const [dr, dc] of directions) {
    const midR = r + dr, midC = c + dc, landR = r + 2 * dr, landC = c + 2 * dc;
    if (
      inBounds(midR, midC) && board[midR][midC] &&
      inBounds(landR, landC) && !board[landR][landC]
    ) {
      out.push({ land: [landR, landC], jumped: [midR, midC] });
    }
  }
  return out;
}

function isInGoalCorner(color, r, c) {
  if (color === "white") return r >= 0 && r <= 2 && c >= 0 && c <= 2;
  return r >= 5 && r <= 7 && c >= 5 && c <= 7;
}

function hasPlayerFinished(board, color) {
  let count = 0;
  for (let r = 0; r < BOARD_SIZE; r++) for (let c = 0; c < BOARD_SIZE; c++) {
    const p = board[r][c];
    if (p && p.color === color && isInGoalCorner(color, r, c)) count++;
  }
  return count === 9;
}

function formatMove(m) {
  const from = m.from ? coordToAlgebraic(m.from) : "?";
  const to = m.to ? coordToAlgebraic(m.to) : "?";
  const kind = m.type === "king" ? "step" : "jump";
  const status = m.provisional ? " (in progress)" : "";
  return `${m.color} ${m.pieceId} ${from} → ${to} (${kind})${status}`;
}

/* ---------- component ---------- */
export default function Board({ mode = "coop" }) {
  // game started gating
  const [started, setStarted] = useState(false);

  // if true, user pressed OK on win modal (board stays, storage wiped, show New Game button)
  const [endedAcknowledged, setEndedAcknowledged] = useState(false);

  // reactive state
  const [board, setBoard] = useState(createInitialBoard);
  const [selected, setSelected] = useState(null);
  const [turn, setTurn] = useState("white");
  const [jumpChain, setJumpChain] = useState(null);
  const [moves, setMoves] = useState([]);
  const [gameOver, setGameOver] = useState(false);
  const [winner, setWinner] = useState(null);

  // UI modal
  const [showWinModal, setShowWinModal] = useState(false);

  // Save-replay UX
  const [saveBusy, setSaveBusy] = useState(false);
  const [replaySavedNotice, setReplaySavedNotice] = useState(false);

  // "3 slots full" modal
  const [showSlotsModal, setShowSlotsModal] = useState(false);
  const [existingReplays, setExistingReplays] = useState([]); // [{id, created_at}]
  const pendingSaveRef = useRef(null); // stores payload if user must delete one first

  // auth
  const { user } = useAuth();

  // refs
  const pendingWhiteFinishRef = useRef(false);

  // if true: never persist again (used after we wipe storage on Win OK)
  const disablePersistRef = useRef(false);

  function emitGuard() {
    // App listens to this to decide if it should show “Abandon game?” modal on nav clicks
    try {
      window.dispatchEvent(new CustomEvent("cornerrace:guard", { detail: { guard: started } }));
    } catch { /* ignore */ }
  }

  useEffect(() => {
    emitGuard();
    return () => {
      // when unmounting, let App know the board is gone
      try { window.dispatchEvent(new CustomEvent("cornerrace:guard", { detail: { guard: false } })); } catch {}
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started]);

  function wipeSavedGameState() {
    disablePersistRef.current = true;
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  }

  // ---------- helper to persist snapshot synchronously ----------
  function saveSnapshot({
    sBoard = board,
    sSelected = selected,
    sTurn = turn,
    sJumpChain = jumpChain,
    sMoves = moves,
    sGameOver = gameOver,
    sWinner = winner,
  } = {}) {
    if (!started) return;
    if (disablePersistRef.current) return;

    try {
      const payload = {
        board: sBoard,
        selected: sSelected,
        turn: sTurn,
        jumpChain: sJumpChain,
        moves: sMoves,
        gameOver: sGameOver,
        winner: sWinner,
        saved_at: new Date().toISOString(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (err) {
      console.warn("Failed to save snapshot:", err);
    }
  }

  // ---------- load saved session once on mount ----------
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        setStarted(false);
        return;
      }

      const saved = JSON.parse(raw);
      if (saved && saved.board && Array.isArray(saved.board) && saved.board.length === BOARD_SIZE) {
        disablePersistRef.current = false;
        setEndedAcknowledged(false);
        setStarted(true);
        setBoard(saved.board);
        setMoves(saved.moves || []);
        setTurn(saved.turn || "white");
        setJumpChain(saved.jumpChain || null);
        setSelected(saved.selected || null);
        setGameOver(!!saved.gameOver);
        setWinner(saved.winner || null);
        if (saved.gameOver) setShowWinModal(true);
      } else {
        setStarted(false);
      }
    } catch (err) {
      console.warn("Failed to load saved game:", err);
      setStarted(false);
    }
  }, []);

  // ---------- fallback: ensure latest snapshot on unload ----------
  useEffect(() => {
    const onBeforeUnload = () => {
      if (!started) return;
      if (disablePersistRef.current) return;

      try {
        const payload = {
          board,
          selected,
          turn,
          jumpChain,
          moves,
          gameOver,
          winner,
          saved_at: new Date().toISOString(),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch { /* ignore */ }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [started, board, selected, turn, jumpChain, moves, gameOver, winner]);

  function startGame() {
    // always start fresh
    disablePersistRef.current = false;
    setEndedAcknowledged(false);

    const initial = createInitialBoard();
    setStarted(true);
    setBoard(initial);
    setSelected(null);
    setTurn("white");
    setJumpChain(null);
    setMoves([]);
    pendingWhiteFinishRef.current = false;
    setGameOver(false);
    setWinner(null);
    setShowWinModal(false);
    setReplaySavedNotice(false);
    setShowSlotsModal(false);
    setExistingReplays([]);
    pendingSaveRef.current = null;

    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }

    // create initial snapshot
    try {
      const payload = {
        board: initial,
        selected: null,
        turn: "white",
        jumpChain: null,
        moves: [],
        gameOver: false,
        winner: null,
        saved_at: new Date().toISOString(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch { /* ignore */ }
  }

  function endGame() {
    // End Game = reset UI back to "Start Game" and wipe localStorage
    wipeSavedGameState();

    const initial = createInitialBoard();
    setStarted(false);
    setEndedAcknowledged(false);
    setBoard(initial);
    setSelected(null);
    setTurn("white");
    setJumpChain(null);
    setMoves([]);
    pendingWhiteFinishRef.current = false;
    setGameOver(false);
    setWinner(null);
    setShowWinModal(false);
    setReplaySavedNotice(false);
    setShowSlotsModal(false);
    setExistingReplays([]);
    pendingSaveRef.current = null;
  }

  // ---------- compute available moves (maps) ----------
  const targetMap = useMemo(() => {
    const map = new Map();
    if (!selected) return map;
    const piece = board[selected.r][selected.c];
    if (!piece || piece.color !== turn) return map;
    getKingMoves(board, selected.r, selected.c).forEach(([r, c]) => map.set(`${r},${c}`, "step"));
    getImmediateJumps(board, selected.r, selected.c).forEach(s => map.set(`${s.land[0]},${s.land[1]}`, "jump"));
    return map;
  }, [selected, board, turn]);

  const chainMap = useMemo(() => {
    const map = new Map();
    if (!jumpChain) return map;
    getImmediateJumps(board, jumpChain.currentR, jumpChain.currentC).forEach(s => map.set(`${s.land[0]},${s.land[1]}`, "jump"));
    return map;
  }, [board, jumpChain]);

  // ---------- helper: evaluate end-of-turn and trigger gameOver if needed ----------
  function evaluateEndOfTurn(updatedBoard, movedColor) {
    if (movedColor === "black") {
      if (hasPlayerFinished(updatedBoard, "black")) {
        if (pendingWhiteFinishRef.current) {
          setWinner("draw");
          setGameOver(true);
          setShowWinModal(true);
          saveSnapshot({ sBoard: updatedBoard, sGameOver: true, sWinner: "draw" });
        } else {
          setWinner("black");
          setGameOver(true);
          setShowWinModal(true);
          saveSnapshot({ sBoard: updatedBoard, sGameOver: true, sWinner: "black" });
        }
      } else if (pendingWhiteFinishRef.current) {
        setWinner("white");
        setGameOver(true);
        setShowWinModal(true);
        saveSnapshot({ sBoard: updatedBoard, sGameOver: true, sWinner: "white" });
      } else {
        pendingWhiteFinishRef.current = false;
        saveSnapshot({ sBoard: updatedBoard });
      }
      pendingWhiteFinishRef.current = false;
      return;
    }

    if (hasPlayerFinished(updatedBoard, "white")) {
      pendingWhiteFinishRef.current = true;
      saveSnapshot({ sBoard: updatedBoard, sGameOver: false });
    } else {
      saveSnapshot({ sBoard: updatedBoard });
    }
  }

  function handleCellClick(r, c) {
    if (!started) return;
    if (gameOver) return;

    if (jumpChain) {
      const key = `${r},${c}`;
      if (!chainMap.has(key)) return;

      const nb = cloneBoard(board);
      const moving = nb[jumpChain.currentR][jumpChain.currentC];
      nb[r][c] = moving;
      nb[jumpChain.currentR][jumpChain.currentC] = null;

      const newMoves = moves.slice();
      if (newMoves.length > 0) {
        const last = newMoves[newMoves.length - 1];
        if (last && last.provisional) {
          newMoves[newMoves.length - 1] = { ...last, to: [r, c], path: [...(last.path || []), [r, c]] };
        }
      }

      const newJumpChain = {
        ...jumpChain,
        currentR: r,
        currentC: c,
        path: [...jumpChain.path, [r, c]],
        jumped: [...jumpChain.jumped, []],
      };

      setBoard(nb);
      setMoves(newMoves);
      setJumpChain(newJumpChain);
      saveSnapshot({ sBoard: nb, sMoves: newMoves, sJumpChain: newJumpChain });
      return;
    }

    const cell = board[r][c];
    if (cell && cell.color === turn) {
      setSelected({ r, c });
      saveSnapshot({ sSelected: { r, c } });
      return;
    }
    if (!selected) return;

    const key = `${r},${c}`;
    const ttype = targetMap.get(key);
    if (!ttype) return;

    const sel = selected;
    const piece = board[sel.r][sel.c];

    if (ttype === "step") {
      const nb = cloneBoard(board);
      nb[r][c] = nb[sel.r][sel.c];
      nb[sel.r][sel.c] = null;

      const newMoves = [...moves, { pieceId: piece.id, color: piece.color, from: [sel.r, sel.c], to: [r, c], type: "king" }];
      const nextTurn = turn === "white" ? "black" : "white";

      setBoard(nb);
      setMoves(newMoves);
      setSelected(null);
      setTurn(nextTurn);
      evaluateEndOfTurn(nb, piece.color);
      return;
    }

    if (ttype === "jump") {
      const startBoard = cloneBoard(board);

      const nb = cloneBoard(board);
      nb[r][c] = nb[sel.r][sel.c];
      nb[sel.r][sel.c] = null;

      const jc = {
        pieceId: piece.id,
        start: [sel.r, sel.c],
        currentR: r,
        currentC: c,
        path: [[r, c]],
        jumped: [],
        startBoard,
      };

      const newMoves = [...moves, { provisional: true, pieceId: piece.id, color: piece.color, from: [sel.r, sel.c], to: [r, c], type: "jump", path: jc.path.slice() }];

      setBoard(nb);
      setJumpChain(jc);
      setMoves(newMoves);
      setSelected(null);
      saveSnapshot({ sBoard: nb, sJumpChain: jc, sMoves: newMoves });
      return;
    }
  }

  function finalizeJumpChain() {
    if (!started) return;
    if (!jumpChain) return;

    const newMoves = moves.slice();
    const last = newMoves[newMoves.length - 1];
    if (!last || !last.provisional) return;

    const consolidated = {
      pieceId: last.pieceId,
      color: last.color,
      from: last.from,
      to: [jumpChain.currentR, jumpChain.currentC],
      type: "jump",
      path: jumpChain.path.slice(),
    };
    newMoves[newMoves.length - 1] = consolidated;

    const nb = cloneBoard(board);
    evaluateEndOfTurn(nb, jumpChain.pieceId.startsWith("W") ? "white" : "black");

    const nextTurn = turn === "white" ? "black" : "white";
    setMoves(newMoves);
    setTurn(nextTurn);
    setJumpChain(null);

    saveSnapshot({ sBoard: nb, sMoves: newMoves, sJumpChain: null, sTurn: nextTurn });
  }

  function cancelJumpChain() {
    if (!started) return;
    if (!jumpChain) return;

    const restored = jumpChain.startBoard ? cloneBoard(jumpChain.startBoard) : cloneBoard(board);

    const newMoves = moves.slice();
    if (newMoves.length > 0) {
      const last = newMoves[newMoves.length - 1];
      if (last && last.provisional) newMoves.pop();
    }

    setBoard(restored);
    setMoves(newMoves);
    setJumpChain(null);

    saveSnapshot({ sBoard: restored, sMoves: newMoves, sJumpChain: null });
  }

  /* ---------- Save replay (registered users only) ---------- */
  async function saveReplayNow(payload) {
    const { error } = await supabase.from("replays").insert([payload]);
    if (error) throw error;
  }

  async function onSaveReplayClick() {
    if (!started) return;
    if (!gameOver || saveBusy || replaySavedNotice) return;
    if (!user) return;

    setSaveBusy(true);
    try {
      const payload = {
        user_id: user.id,
        initial_board: createInitialBoard(),
        moves,
      };

      const { data: rows, error: listErr } = await supabase
        .from("replays")
        .select("id, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (listErr) throw listErr;

      const existing = rows || [];
      if (existing.length < 3) {
        await saveReplayNow(payload);
        setReplaySavedNotice(true);
        return;
      }

      pendingSaveRef.current = payload;
      setExistingReplays(existing.slice(0, 3));
      setShowSlotsModal(true);
    } catch (err) {
      console.error(err);
      alert("Failed to save replay.");
    } finally {
      setSaveBusy(false);
    }
  }

  async function deleteOldAndSave(oldReplayId) {
    if (!user || !pendingSaveRef.current) return;
    setSaveBusy(true);
    try {
      const { error: delErr } = await supabase
        .from("replays")
        .delete()
        .eq("id", oldReplayId)
        .eq("user_id", user.id);

      if (delErr) throw delErr;

      await saveReplayNow(pendingSaveRef.current);

      pendingSaveRef.current = null;
      setShowSlotsModal(false);
      setReplaySavedNotice(true);
    } catch (err) {
      console.error(err);
      alert("Failed to delete/save replay.");
    } finally {
      setSaveBusy(false);
    }
  }

  function onWinOk() {
    // ✅ Do NOT reset board. Just wipe localStorage state so refresh won’t resurrect it.
    wipeSavedGameState();
    setEndedAcknowledged(true);
    setShowWinModal(false);
  }

  const boardLocked = (!started) || gameOver;

  return (
    <div className="game-area" data-mode={mode}>
      <div className="game-center">
        {/* left column: board */}
        <div className="board-column">
          <div className="board-wrapper">
            <div className={`board ${boardLocked ? "locked" : ""}`}>
              {board.flatMap((row, r) => row.map((cell, c) => {
                const isLight = (r + c) % 2 === 0;
                const isSelected = selected && selected.r === r && selected.c === c;
                const key = `${r},${c}`;
                const isTargetJump = jumpChain ? chainMap.has(key) : targetMap.get(key) === "jump";
                const isTargetStep = jumpChain ? false : targetMap.get(key) === "step";
                const classes = [
                  "cell",
                  isLight ? "light" : "dark",
                  isSelected ? "selected" : "",
                  isTargetStep ? "target-step" : "",
                  isTargetJump ? "target-jump" : "",
                ].join(" ");

                return (
                  <div key={`${r}-${c}`} className={classes} onClick={() => handleCellClick(r, c)}>
                    {cell ? <div className={`piece ${cell.color === "white" ? "white" : "black"}`} /> : null}
                  </div>
                );
              }))}
            </div>
          </div>
        </div>

        {/* right column */}
        <div className="sidebar">
          <div className="info-card">
            <div className="info-title">Status</div>
            <div style={{ fontWeight: 700 }}>
              {!started ? "Game not started" : (gameOver ? "Game ended" : (turn === "white" ? "White to move" : "Black to move"))}
            </div>
          </div>

          <div className="info-card">
            <div className="info-title">Controls</div>

            <div className="controls-row">
              <div className="left-controls">
                <button onClick={finalizeJumpChain} disabled={!started || !jumpChain}>End Jump</button>
                <button onClick={cancelJumpChain} disabled={!started || !jumpChain}>Cancel Jump</button>
              </div>

              <div className="right-controls">
                {!started ? (
                  <button className="btn-reset" onClick={startGame}>Start Game</button>
                ) : (gameOver && endedAcknowledged) ? (
                  <button className="btn-reset" onClick={startGame}>New Game</button>
                ) : (
                  <button className="btn-reset" onClick={endGame}>End Game</button>
                )}
              </div>
            </div>
          </div>

          <div className="info-card">
            <div className="info-title">Move list</div>

            {started && gameOver && user && (
              <div style={{ marginBottom: 10 }}>
                {replaySavedNotice ? (
                  <div className="saved-notice">The replay of this game has been saved to your profile.</div>
                ) : (
                  <button onClick={onSaveReplayClick} disabled={saveBusy}>
                    {saveBusy ? "Saving..." : "Save replay"}
                  </button>
                )}
              </div>
            )}

            <div className="replays-list">
              <div className="moves-list">
                {moves.length === 0 ? (
                  <div className="muted">{started ? "No moves yet" : "Press Start Game to begin"}</div>
                ) : (
                  <ol>
                    {moves.map((m, i) => <li key={i}>{formatMove(m)}</li>)}
                  </ol>
                )}
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* WIN MODAL */}
      {showWinModal && (
        <div className="simple-modal">
          <div className="simple-modal-card">
            <h2 style={{ marginTop: 0 }}>{winner === "draw" ? "Draw!" : `${winner} wins!`}</h2>
            <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
              <button className="modal-btn" onClick={onWinOk}>OK</button>
              <button className="modal-btn" onClick={startGame}>New Game</button>

              {user && !replaySavedNotice && (
                <button className="modal-btn" onClick={onSaveReplayClick} disabled={saveBusy || !gameOver}>
                  {saveBusy ? "Saving..." : "Save Replay"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SLOTS FULL MODAL (delete one) */}
      {showSlotsModal && (
        <div className="slots-modal modal-overlay" role="dialog" aria-modal="true">
          <div className="slots-modal-card">
            <div className="slots-header">
              You have already reached the maximum number of replays! Delete one to make space!
            </div>

            <div className="slots-list">
              {existingReplays.map((r) => {
                const d = new Date(r.created_at);
                const nice =
                  `${String(d.getDate()).padStart(2, "0")}.` +
                  `${String(d.getMonth() + 1).padStart(2, "0")}.` +
                  `${d.getFullYear()} ` +
                  `${String(d.getHours()).padStart(2, "0")}:` +
                  `${String(d.getMinutes()).padStart(2, "0")}:` +
                  `${String(d.getSeconds()).padStart(2, "0")}`;

                return (
                  <div className="slots-row" key={r.id}>
                    <div className="slots-box">Saved: {nice}</div>
                    <button
                      className="slots-delete"
                      onClick={() => deleteOldAndSave(r.id)}
                      disabled={saveBusy}
                      title="Delete"
                    >
                      🗑
                    </button>
                  </div>
                );
              })}
            </div>

            <div style={{ display: "flex", justifyContent: "center" }}>
              <button
                className="slots-cancel"
                onClick={() => { setShowSlotsModal(false); pendingSaveRef.current = null; }}
                disabled={saveBusy}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}