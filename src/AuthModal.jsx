// src/AuthModal.jsx
import { useEffect, useState } from "react";
import { useAuth } from "./useAuth";

/**
 * Auth modal with optional `prompt` prop:
 * - prompt (string) if provided becomes the modal heading (used for protected-action hints)
 *
 * Props:
 *  - onClose(): called when modal should close
 *  - prompt?: string (optional) - if set, modal heading will show this text instead of "Log in"
 */
export default function AuthModal({ onClose, prompt = null }) {
  const { signIn, signUp, user } = useAuth();

  const [tab, setTab] = useState("login"); // "login" | "signup"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // auto-close if user becomes logged in
  useEffect(() => {
    if (user) onClose();
  }, [user, onClose]);

  async function doLogin(e) {
    e?.preventDefault();
    setError("");
    setBusy(true);
    try {
      await signIn(email, password);
      // auto-close handled by effect
    } catch (err) {
      setError(err?.message || "Login failed");
    } finally {
      setBusy(false);
    }
  }

  async function doSignup(e) {
    e?.preventDefault();
    setError("");
    setBusy(true);
    try {
      const data = await signUp(email, password);
      if (data?.session) {
        return; // logged in immediately; effect will close
      }
      setError("Account created. Please check your email and confirm your account.");
    } catch (err) {
      setError(err?.message || "Signup failed");
    } finally {
      setBusy(false);
    }
  }

  function continueAsGuest() {
    // close modal and clear prompt
    onClose();
  }

  // If a prompt is provided (e.g. "To access this feature you must log in") show it as heading.
  const heading = prompt ?? (tab === "login" ? "Log in" : "Create account");

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true">
      <div className="auth-modal">
        <h2>{heading}</h2>

        {/* If prompt exists, also show a short instruction and force user to sign in.
            We still show the form — user can sign in directly. */}
        {prompt && <div style={{ marginBottom: 10, color: "#9fb1d9" }}>Please sign in to continue.</div>}

        <div className="tab-row">
          <div className={`tab ${tab === "login" ? "active": ""}`} onClick={() => setTab("login")}>Log in</div>
          <div className={`tab ${tab === "signup" ? "active": ""}`} onClick={() => setTab("signup")}>Sign up</div>
        </div>

        <form className="auth-form" onSubmit={tab === "login" ? doLogin : doSignup}>
          <input type="email" placeholder="Email" value={email} onChange={(e)=>setEmail(e.target.value)} required />
          <input type="password" placeholder="Password" value={password} onChange={(e)=>setPassword(e.target.value)} required />
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" disabled={busy}>{busy ? "Please wait..." : (tab === "login" ? "Sign in" : "Create")}</button>
            <button type="button" onClick={continueAsGuest}>Continue as guest</button>
          </div>
        </form>

        {error && <div style={{ color: "#ffb4b4", marginTop: 8 }}>{error}</div>}

        <div className="modal-foot">
          Guests can play freely. Create an account to save replays and stats.
        </div>
      </div>
    </div>
  );
}