// src/Profile.jsx (v3)
import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import { useAuth } from "./useAuth";
import "./Profile.css";

function formatSavedLabel(dateStr) {
  try {
    const d = new Date(dateStr);
    const pad = (n) => String(n).padStart(2, "0");
    return `Saved: ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}. ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  } catch {
    return "Saved: —";
  }
}

export default function Profile({ onOpenReplay }) {
  const { user } = useAuth();
  const [replays, setReplays] = useState([]);
  const [loading, setLoading] = useState(true);

  async function loadReplays() {
    if (!user) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("replays")
        .select("id, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(3);

      if (error) throw error;
      setReplays(data || []);
    } catch (e) {
      console.error(e);
      setReplays([]);
    } finally {
      setLoading(false);
    }
  }

  async function deleteReplay(id) {
    if (!user) return;
    try {
      const { error } = await supabase.from("replays").delete().eq("id", id);
      if (error) throw error;
      await loadReplays();
    } catch (e) {
      console.error(e);
      alert("Failed to delete replay.");
    }
  }

  useEffect(() => {
    loadReplays();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const slots = useMemo(() => {
    const out = [];
    for (let i = 0; i < 3; i++) out.push(replays[i] ?? null);
    return out;
  }, [replays]);

  return (
    <div className="profile-page">
      <div className="profile-container">
        <div className="profile-card">
          <div className="profile-card-title">Saved replays</div>

          {loading ? (
            <div style={{ padding: 14, color: "#cbd5e1" }}>Loading…</div>
          ) : (
            <div className="replay-slots">
              {slots.map((r, idx) => {
                const empty = !r;
                return (
                  <div className="replay-slot-row" key={idx}>
                    <div className={`replay-slot-box ${empty ? "empty" : ""}`}>
                      {empty ? "Empty" : formatSavedLabel(r.created_at)}
                    </div>

                    {!empty && (
                      <div className="replay-slot-actions">
                        <button
                          className="replay-slot-btn"
                          onClick={() => onOpenReplay?.(r.id)}
                        >
                          Load
                        </button>

                        <button
                          className="replay-slot-btn danger"
                          onClick={() => deleteReplay(r.id)}
                          title="Delete replay"
                          aria-label="Delete replay"
                        >
                          🗑
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="profile-card">
          <div className="profile-card-title">Statistics</div>
          <div style={{ color: "#cbd5e1" }}>Coming soon…</div>
        </div>
      </div>
    </div>
  );
}