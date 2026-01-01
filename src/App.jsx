// src/App.jsx (v3)
import { useEffect, useState } from "react";
import "./App.css";
import AuthModal from "./AuthModal";
import { useAuth } from "./useAuth";
import Board from "./Board";
import Profile from "./Profile";
import ReplayViewer from "./ReplayViewer";

const STORAGE_KEY = "cornerrace_game_v1";

function RulesPanel() {
  return (
    <div className="rules-page">
      <div className="rules-card">
        <h1>Rules & Tips</h1>
        <p>Objective: get all 9 of your pieces into the opponent's starting corner.</p>
        <ul>
          <li>White moves first.</li>
          <li>Move one step in any direction OR jump over an adjacent piece.</li>
          <li>Jumps do not capture pieces.</li>
          <li>Jump chaining is optional.</li>
          <li>If White finishes, Black gets one final reply move — if Black also finishes, it’s a draw.</li>
        </ul>
      </div>
    </div>
  );
}

export default function App() {
  const { user, loading, signOut } = useAuth();

  const VIEW_KEY = "cornerrace_view";
  const [viewState, setViewState] = useState(() => {
    try { return localStorage.getItem(VIEW_KEY) || "play"; } catch { return "play"; }
  });

  function setView(v) {
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* nothing */ }
    setViewState(v);
  }

  const [modalOpen, setModalOpen] = useState(() => !user);
  const [authPrompt, setAuthPrompt] = useState(null);

  // abandon-game guard from Board (via custom event)
  const [gameGuard, setGameGuard] = useState(false);

  // abandon modal state
  const [showAbandonModal, setShowAbandonModal] = useState(false);
  const [pendingTarget, setPendingTarget] = useState(null);

  useEffect(() => {
    function onGuard(e) {
      const guard = !!e?.detail?.guard;
      setGameGuard(guard);
    }
    window.addEventListener("cornerrace:guard", onGuard);
    return () => window.removeEventListener("cornerrace:guard", onGuard);
  }, []);

  useEffect(() => {
    if (user && modalOpen) {
      const t = setTimeout(() => setModalOpen(false), 0);
      return () => clearTimeout(t);
    }
  }, [user, modalOpen]);

  if (loading) return <div className="loading">Loading...</div>;

  function openAuth(prompt = null) {
    setAuthPrompt(prompt);
    setModalOpen(true);
  }

  function goViewImmediate(target) {
    if ((target === "profile" || target === "customization") && !user) {
      openAuth("To access this feature you must log in");
      return;
    }
    setView(target);
    setModalOpen(false);
    setAuthPrompt(null);
    window.scrollTo(0, 0);
  }

  function goView(target) {
    // If we are currently playing and guard is active -> confirm abandon
    const onPlayScreen = viewState.startsWith("play:");
    if (onPlayScreen && gameGuard) {
      setPendingTarget(target);
      setShowAbandonModal(true);
      return;
    }
    goViewImmediate(target);
  }

  function startMode(mode) {
    setView(`play:${mode}`);
    setModalOpen(false);
    setAuthPrompt(null);
    window.scrollTo(0, 0);
  }

  function handleLogout() {
    signOut();
    setView("play");
    setAuthPrompt(null);
    setModalOpen(false);
  }

  function confirmAbandon() {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    setShowAbandonModal(false);
    setGameGuard(false);

    const target = pendingTarget;
    setPendingTarget(null);
    if (target) goViewImmediate(target);
  }

  function cancelAbandon() {
    setShowAbandonModal(false);
    setPendingTarget(null);
  }

  // replay viewer view
  if (viewState.startsWith("replay:")) {
    const replayId = viewState.split(":")[1];
    return (
      <div>
        <nav className="top-nav">
          <div className="nav-left">Corner Race</div>

          <div className="nav-center">
            <button className="nav-link" onClick={() => goView("rules")}>Rules & Tips</button>
            <button className="nav-link" onClick={() => goView("play")}>Play</button>
            <button className="nav-link" onClick={() => goView("profile")}>Profile</button>
            <button className="nav-link" onClick={() => goView("customization")}>Customization</button>
          </div>

          <div className="nav-right">
            {user ? (
              <>
                <span className="nav-user">{user.email}</span>
                <button className="nav-button" onClick={handleLogout}>Log out</button>
              </>
            ) : (
              <button className="nav-button" onClick={() => openAuth()}>Log in / Sign up</button>
            )}
          </div>
        </nav>

        <main className="page-with-nav">
          <ReplayViewer replayId={replayId} onBack={() => goView("profile")} />
        </main>

        {modalOpen && <AuthModal onClose={() => { setModalOpen(false); setAuthPrompt(null); }} prompt={authPrompt} />}
      </div>
    );
  }

  // playing a mode
  if (viewState.startsWith("play:")) {
    const mode = viewState.split(":")[1];
    return (
      <div>
        <nav className="top-nav">
          <div className="nav-left">Corner Race</div>

          <div className="nav-center">
            <button className="nav-link" onClick={() => goView("rules")}>Rules & Tips</button>
            <button className="nav-link" onClick={() => goView("play")}>Play</button>
            <button className="nav-link" onClick={() => goView("profile")}>Profile</button>
            <button className="nav-link" onClick={() => goView("customization")}>Customization</button>
          </div>

          <div className="nav-right">
            {user ? (
              <>
                <span className="nav-user">{user.email}</span>
                <button className="nav-button" onClick={handleLogout}>Log out</button>
              </>
            ) : (
              <button className="nav-button" onClick={() => openAuth()}>Log in / Sign up</button>
            )}
          </div>
        </nav>

        <main className="page-with-nav">
          <div style={{ padding: 18 }}>
            <Board mode={mode} />
          </div>
        </main>

        {modalOpen && <AuthModal onClose={() => { setModalOpen(false); setAuthPrompt(null); }} prompt={authPrompt} />}

        {showAbandonModal && (
          <div className="modal-overlay" role="dialog" aria-modal="true">
            <div className="auth-modal">
              <h2 style={{ marginTop: 0 }}>Abandon game?</h2>
              <div style={{ color: "#9fb1d9", marginBottom: 14 }}>
                This action will abandon the current game. Are you sure?
              </div>
              <div style={{ display: "flex", gap: 10 }}>
                <button className="nav-button" onClick={confirmAbandon}>Abandon game</button>
                <button className="small-btn" onClick={cancelAbandon}>Cancel</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // normal pages
  return (
    <div>
      <nav className="top-nav">
        <div className="nav-left">Corner Race</div>

        <div className="nav-center">
          <button className="nav-link" onClick={() => goView("rules")}>Rules & Tips</button>
          <button className="nav-link" onClick={() => goView("play")}>Play</button>
          <button className="nav-link" onClick={() => goView("profile")}>Profile</button>
          <button className="nav-link" onClick={() => goView("customization")}>Customization</button>
        </div>

        <div className="nav-right">
          {user ? (
            <>
              <span className="nav-user">{user.email}</span>
              <button className="nav-button" onClick={handleLogout}>Log out</button>
            </>
          ) : (
            <button className="nav-button" onClick={() => openAuth()}>Log in / Sign up</button>
          )}
        </div>
      </nav>

      <main className="page-with-nav">
        {viewState === "rules" && <RulesPanel />}

        {viewState === "play" && (
          <div className={`landing ${modalOpen ? "blurred" : ""}`}>
            <div className="left">
              <h1>Corner Race</h1>

              {!user && (
                <p style={{ color: "#bfe0ff", marginTop: 16 }}>
                  Playing as a guest means you won’t be able to save game replays,
                  track statistics, or customize your board and pieces.
                </p>
              )}
            </div>

            <div className="right center-col">
              <h3>Choose mode</h3>
              <div className="mode-grid">
                <div className="mode-tile" onClick={() => startMode("coop")}>
                  <div className="thumb">Co-op</div>
                  <div style={{ flex: 1 }}>
                    <div className="title">Co-op (same PC)</div>
                    <div className="info">Play locally on one computer.</div>
                  </div>
                </div>

                <div className="mode-tile" onClick={() => startMode("multiplayer")}>
                  <div className="thumb">Online</div>
                  <div style={{ flex: 1 }}>
                    <div className="title">Multiplayer</div>
                    <div className="info">Play with someone on another computer (requires server).</div>
                  </div>
                </div>

                <div className="mode-tile" onClick={() => startMode("ai")}>
                  <div className="thumb">AI</div>
                  <div style={{ flex: 1 }}>
                    <div className="title">Play vs AI</div>
                    <div className="info">Practice against the built-in AI bot.</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {viewState === "profile" && (
          <Profile onOpenReplay={(id) => setView(`replay:${id}`)} />
        )}

        {viewState === "customization" && (
          <div className="placeholder-page">
            <div className="placeholder-content">Customization page (placeholder)</div>
          </div>
        )}
      </main>

      {modalOpen && <AuthModal onClose={() => { setModalOpen(false); setAuthPrompt(null); }} prompt={authPrompt} />}
    </div>
  );
}