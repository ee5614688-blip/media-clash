import React, { useState, useEffect, useRef, useCallback } from "react";
import { initializeApp } from "firebase/app";
import {
  getDatabase, ref, set, get, push,
  onValue, update, remove, off, onDisconnect,
} from "firebase/database";

// ══════════════════════════════════════════════════════════════════
// 🔥 Firebase設定（あなたのプロジェクト）
// ══════════════════════════════════════════════════════════════════
const firebaseConfig = {
  apiKey: "AIzaSyC58w32WEFlBtg3hy26_TJzY1vubxf74NM",
  authDomain: "media-clash-43b92.firebaseapp.com",
  databaseURL: "https://media-clash-43b92-default-rtdb.firebaseio.com",
  projectId: "media-clash-43b92",
  storageBucket: "media-clash-43b92.firebasestorage.app",
  messagingSenderId: "687914782951",
  appId: "1:687914782951:web:087eba12fa3e131c6b5242",
};
const firebaseApp = initializeApp(firebaseConfig);
const db = getDatabase(firebaseApp);

// ══════════════════════════════════════════════════════════════════
// ⚙️  SETTINGS
// ══════════════════════════════════════════════════════════════════
const CONFIG = {
  siteName: "MEDIA CLASH",
  siteTagline: "お気に入りをぶつけ合え",
  description:
    "動画・画像・音声などのURLを貼り付けて対戦。\n第三者の審判が作品を鑑賞し、勝者を決めるメディアバトルサイト。",
  battleDurationMs: 2 * 60 * 1000,   // ← バトル時間（ミリ秒）2分
  judgingDurationMs: 60 * 1000,       // ← 審判時間（ミリ秒）1分
};

const HISTORY_KEY = "mediaclash-history";
const SESSION_KEY = "mediaclash-session";

// ── ユーティリティ ────────────────────────────────────────────────
const fmt = (s) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const fmtDate = (ts) => {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

const USER_NAMES = [
  "炎のライオン","氷のタカ","嵐のサメ","闇のドラゴン","光のフェニックス",
  "鋼のオオカミ","雷のトラ","風のキツネ","水のタヌキ","地のクマ",
  "霧のヒョウ","砂のワシ","森のシカ","海のクジラ","空のワタリドリ",
];

function getSession() {
  try {
    const saved = sessionStorage.getItem(SESSION_KEY);
    if (saved) return JSON.parse(saved);
  } catch (_) {}
  const s = {
    userId: Math.random().toString(36).substr(2, 9),
    name: USER_NAMES[Math.floor(Math.random() * USER_NAMES.length)],
  };
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (_) {}
  return s;
}

function detectMedia(url) {
  if (!url) return null;
  if (/youtu(\.be|be\.com)/.test(url)) return "youtube";
  if (/\.(jpe?g|png|gif|webp|svg)(\?|$)/i.test(url)) return "image";
  if (/\.(mp3|wav|ogg|m4a)(\?|$)/i.test(url)) return "audio";
  if (/\.(mp4|webm)(\?|$)/i.test(url)) return "video";
  if (/^https?:\/\//.test(url)) return "link";
  return null;
}
function getYTId(url) {
  const m = url.match(/(?:v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

// ── MediaCard ─────────────────────────────────────────────────────
function MediaCard({ url, color = "#ff6b35", compact = false }) {
  const type = detectMedia(url);
  const h = compact ? 130 : 180;
  const base = {
    border: `2px solid ${url ? color : color + "22"}`,
    borderRadius: 10, overflow: "hidden", background: "#080810",
    minHeight: h, display: "flex", alignItems: "center",
    justifyContent: "center", flexDirection: "column",
  };
  if (!url) return (
    <div style={base}>
      <span style={{ fontSize: compact ? "1.8rem" : "2.5rem" }}>📭</span>
      <span style={{ color: "#2a2a4a", fontSize: "0.75rem", marginTop: 6 }}>未投稿</span>
    </div>
  );
  if (type === "youtube") {
    const id = getYTId(url);
    return <div style={{ ...base, minHeight: 0 }}>
      <iframe width="100%" height={compact ? 140 : 210}
        src={`https://www.youtube.com/embed/${id}`}
        style={{ border: "none", display: "block" }} allowFullScreen title="yt" />
    </div>;
  }
  if (type === "image") return <div style={base}>
    <img src={url} alt="" style={{ maxWidth: "100%", maxHeight: compact ? 140 : 240, objectFit: "contain" }} />
  </div>;
  if (type === "audio") return <div style={{ ...base, padding: 16, gap: 10 }}>
    <span style={{ fontSize: compact ? "1.8rem" : "2.2rem" }}>🎵</span>
    <audio controls src={url} style={{ width: "100%" }} />
  </div>;
  if (type === "video") return <div style={base}>
    <video controls src={url} style={{ maxWidth: "100%", maxHeight: compact ? 140 : 240 }} />
  </div>;
  return <div style={{ ...base, padding: 14, gap: 8 }}>
    <span style={{ fontSize: "1.8rem" }}>🔗</span>
    <a href={url} target="_blank" rel="noopener noreferrer"
      style={{ color, fontSize: "0.72rem", wordBreak: "break-all", textAlign: "center" }}>{url}</a>
  </div>;
}

// ── HOME ─────────────────────────────────────────────────────────
function Home({ onStart, onHistory, historyCount, myName }) {
  return (
    <div style={{
      minHeight: "100vh", display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
      padding: "32px 16px", textAlign: "center",
      position: "relative", overflow: "hidden",
      background: "radial-gradient(ellipse at 50% -5%, #22083a 0%, #07070d 65%)",
    }}>
      <style>{`
        @keyframes spin{to{transform:rotate(360deg)}}
        @keyframes blink{0%,100%{opacity:1}50%{opacity:.25}}
        @keyframes shimmer{0%{background-position:200% center}100%{background-position:-200% center}}
        .mc-start:hover{transform:scale(1.06)!important;box-shadow:0 0 60px rgba(255,107,53,.7)!important}
        .mc-start{transition:transform .2s,box-shadow .2s!important}
        .mc-hist:hover{border-color:#444466!important;color:#aaaacc!important}
        .mc-hist{transition:border-color .2s,color .2s!important}
      `}</style>
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", backgroundImage: "linear-gradient(rgba(255,107,53,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(255,107,53,.04) 1px,transparent 1px)", backgroundSize: "56px 56px" }} />
      <div style={{ position: "relative", zIndex: 1, maxWidth: 500 }}>
        <div style={{ fontFamily: "'Bebas Neue',sans-serif", fontSize: "clamp(4rem,16vw,8.5rem)", letterSpacing: ".06em", background: "linear-gradient(120deg,#ff6b35 0%,#ffd700 40%,#00d4ff 80%,#ff6b35 100%)", backgroundSize: "300% auto", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", lineHeight: 1, animation: "shimmer 6s linear infinite" }}>
          {CONFIG.siteName}
        </div>
        <div style={{ fontFamily: "'Bebas Neue',sans-serif", fontSize: "clamp(.85rem,2.5vw,1rem)", color: "#ffd700", letterSpacing: ".35em", marginBottom: 24, opacity: 0.75 }}>
          {CONFIG.siteTagline}
        </div>
        {/* あなたの名前 */}
        <div style={{ fontSize: "0.78rem", color: "#444466", marginBottom: 24 }}>
          あなたの名前：<span style={{ color: "#ff6b35", fontWeight: 700 }}>{myName}</span>
        </div>
        <p style={{ color: "#6a6a8a", lineHeight: 2, fontSize: "0.92rem", marginBottom: 48, whiteSpace: "pre-line", padding: "18px 22px", background: "rgba(255,255,255,.03)", borderRadius: 12, border: "1px solid rgba(255,255,255,.055)" }}>
          {CONFIG.description}
        </p>
        <button className="mc-start" onClick={onStart} style={{ background: "linear-gradient(135deg,#ff6b35,#ff2200)", border: "none", borderRadius: 50, padding: "18px 64px", fontSize: "1.2rem", fontFamily: "'Bebas Neue',sans-serif", letterSpacing: ".2em", color: "#fff", cursor: "pointer", boxShadow: "0 0 40px rgba(255,107,53,.45)", display: "block", margin: "0 auto" }}>
          ⚔️ マッチングスタート
        </button>
        {historyCount > 0 && (
          <button className="mc-hist" onClick={onHistory} style={{ background: "transparent", border: "1px solid #222235", borderRadius: 50, padding: "10px 28px", fontSize: "0.82rem", color: "#444466", cursor: "pointer", display: "block", margin: "18px auto 0", letterSpacing: ".1em" }}>
            📋 対戦履歴を見る（{historyCount}件）
          </button>
        )}
      </div>
    </div>
  );
}

// ── MATCHING ─────────────────────────────────────────────────────
function Matching() {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 28, background: "#07070d" }}>
      <div style={{ fontFamily: "'Bebas Neue',sans-serif", fontSize: "2rem", color: "#ffd700", letterSpacing: ".3em", animation: "blink 1.2s ease-in-out infinite" }}>
        MATCHING...
      </div>
      <div style={{ width: 70, height: 70, border: "3px solid #ff6b35", borderTopColor: "transparent", borderRadius: "50%", animation: "spin .9s linear infinite" }} />
      <div style={{ color: "#444466", fontSize: "0.85rem" }}>ランダムな対戦相手を探しています…</div>
      <div style={{ color: "#2a2a3a", fontSize: "0.75rem" }}>相手が見つかるまでお待ちください</div>
    </div>
  );
}

// ── BATTLE / JUDGING ─────────────────────────────────────────────
function Battle({
  phase, myName, oppName,
  myUrl, oppUrl, myInput, setMyInput, submitMedia,
  timeLeft, judgeTimeLeft,
  chat, chatScrollRef, chatIn, setChatIn, sendChat,
  votes, hasVoted, vote,
}) {
  const isJudging = phase === "judging";
  const t = isJudging ? judgeTimeLeft : timeLeft;
  const urgent = t < 30;
  const tColor = urgent ? "#ff2200" : t < 60 ? "#ffd700" : "#00d4ff";
  const inp = { background: "#0d0d18", border: "1px solid #1e1e32", borderRadius: 8, padding: "9px 13px", color: "#e8e8f0", fontSize: "0.82rem", outline: "none", width: "100%", boxSizing: "border-box" };
  const msgColor = (type) => ({ system: "#ffd700", judge: "#b088ff", opp: "#00d4ff", my: "#ff6b35" }[type] || "#aaaacc");

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#07070d" }}>
      {/* Header */}
      <div style={{ background: "#090912", borderBottom: "1px solid #181828", padding: "10px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        <div style={{ fontFamily: "'Bebas Neue',sans-serif", fontSize: "1.4rem", color: "#ff6b35", letterSpacing: ".1em" }}>{CONFIG.siteName}</div>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: "0.62rem", color: "#444466", letterSpacing: ".25em" }}>{isJudging ? "⚖️ JUDGING" : "⚔️ BATTLE"}</div>
          <div style={{ fontFamily: "'Bebas Neue',sans-serif", fontSize: "2.4rem", color: tColor, lineHeight: 1, textShadow: `0 0 20px ${tColor}44`, transition: "color .3s", animation: urgent ? "blink .5s ease-in-out infinite" : "none" }}>
            {fmt(t)}
          </div>
          {!isJudging && <div style={{ fontSize: "0.6rem", color: "#2a2a44", marginTop: 2 }}>別タブでURL検索中もタイマー継続中</div>}
        </div>
        <div style={{ fontSize: "0.85rem", display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ color: "#ff6b35", fontWeight: 700 }}>{votes.my}</span>
          <span style={{ color: "#333355" }}>vs</span>
          <span style={{ color: "#00d4ff", fontWeight: 700 }}>{votes.opp}</span>
          <span style={{ color: "#444466", fontSize: "0.72rem" }}>票</span>
        </div>
      </div>

      {/* Arena */}
      <div style={{ display: "flex", flexWrap: "wrap", flex: 1, gap: 1, background: "#111120" }}>
        <div style={{ flex: "1 1 260px", background: "#07070d", padding: 16, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
            <div style={{ width: 9, height: 9, borderRadius: "50%", background: "#ff6b35", boxShadow: "0 0 8px #ff6b35" }} />
            <span style={{ fontWeight: 700, color: "#ff6b35", fontSize: "0.88rem" }}>{myName}（あなた）</span>
          </div>
          <MediaCard url={myUrl} color="#ff6b35" />
          {!isJudging && (myUrl
            ? <div style={{ fontSize: "0.78rem", color: "#55cc77", marginTop: 8 }}>✅ 投稿済み</div>
            : <div style={{ marginTop: 10, display: "flex", gap: 8 }}>
              <input value={myInput} onChange={e => setMyInput(e.target.value)}
                onKeyDown={e => e.key === "Enter" && submitMedia()}
                placeholder="YouTube・画像・音声URLを貼り付け…"
                style={{ ...inp, flex: 1 }} />
              <button onClick={submitMedia} style={{ background: "#ff6b35", border: "none", borderRadius: 8, padding: "9px 16px", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: "0.82rem", whiteSpace: "nowrap" }}>投稿</button>
            </div>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", background: "#07070d", padding: "0 10px" }}>
          <span style={{ fontFamily: "'Bebas Neue',sans-serif", fontSize: "1.5rem", color: "#1e1e33" }}>VS</span>
        </div>
        <div style={{ flex: "1 1 260px", background: "#07070d", padding: 16, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
            <div style={{ width: 9, height: 9, borderRadius: "50%", background: "#00d4ff", boxShadow: "0 0 8px #00d4ff" }} />
            <span style={{ fontWeight: 700, color: "#00d4ff", fontSize: "0.88rem" }}>{oppName || "相手を待っています…"}</span>
          </div>
          <MediaCard url={oppUrl} color="#00d4ff" />
        </div>
      </div>

      {/* Vote */}
      {isJudging && !hasVoted && (
        <div style={{ background: "#090912", borderTop: "1px solid #181828", padding: "12px 16px", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ color: "#666688", fontSize: "0.8rem", whiteSpace: "nowrap" }}>⚖️ 投票：</span>
          <button onClick={() => vote("my")} style={{ flex: 1, background: "rgba(255,107,53,.12)", border: "2px solid #ff6b35", borderRadius: 8, padding: 10, color: "#ff6b35", fontWeight: 700, cursor: "pointer", fontSize: "0.82rem", minWidth: 100 }}>🔥 {myName}</button>
          <button onClick={() => vote("opp")} style={{ flex: 1, background: "rgba(0,212,255,.12)", border: "2px solid #00d4ff", borderRadius: 8, padding: 10, color: "#00d4ff", fontWeight: 700, cursor: "pointer", fontSize: "0.82rem", minWidth: 100 }}>💧 {oppName}</button>
        </div>
      )}
      {isJudging && hasVoted && (
        <div style={{ background: "#090912", borderTop: "1px solid #181828", padding: "10px", textAlign: "center", color: "#55cc77", fontSize: "0.82rem" }}>
          ✅ 投票済み — 結果を待っています…
        </div>
      )}

      {/* Chat */}
      <div style={{ background: "#060610", borderTop: "1px solid #141424", display: "flex", flexDirection: "column", height: 210 }}>
        <div style={{ padding: "5px 14px", borderBottom: "1px solid #141424", fontSize: "0.65rem", color: "#333355", letterSpacing: ".18em" }}>💬 LIVE CHAT</div>
        <div ref={chatScrollRef} style={{ flex: 1, overflowY: "auto", padding: "6px 14px", display: "flex", flexDirection: "column", gap: 3 }}>
          {chat.map(m => (
            <div key={m.id} style={{ fontSize: "0.78rem", lineHeight: 1.55 }}>
              <span style={{ fontWeight: 700, marginRight: 5, color: msgColor(m.type) }}>{m.name}:</span>
              <span style={{ color: "#b0b0cc" }}>{m.msg}</span>
            </div>
          ))}
        </div>
        <div style={{ padding: "6px 10px", borderTop: "1px solid #141424", display: "flex", gap: 8 }}>
          <input value={chatIn} onChange={e => setChatIn(e.target.value)}
            onKeyDown={e => e.key === "Enter" && sendChat()}
            placeholder="チャットメッセージを入力…"
            style={{ ...inp, flex: 1, padding: "7px 11px" }} />
          <button onClick={sendChat} style={{ background: "#191928", border: "none", borderRadius: 8, padding: "7px 14px", color: "#8888aa", cursor: "pointer", fontSize: "0.78rem" }}>送信</button>
        </div>
      </div>
    </div>
  );
}

// ── RESULTS ──────────────────────────────────────────────────────
function Results({ myName, oppName, myUrl, oppUrl, votes, onRematch, onEnd }) {
  const myWin = votes.my > votes.opp;
  const draw = votes.my === votes.opp;
  const wColor = myWin ? "#ff6b35" : "#00d4ff";
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "32px 16px", textAlign: "center", background: "radial-gradient(ellipse at 50% 0%, #1a0a2e 0%, #07070d 70%)" }}>
      <div style={{ fontSize: "0.7rem", color: "#333355", letterSpacing: ".35em", marginBottom: 10 }}>BATTLE RESULT</div>
      {draw
        ? <div style={{ fontFamily: "'Bebas Neue',sans-serif", fontSize: "clamp(3rem,12vw,6rem)", color: "#ffd700", textShadow: "0 0 50px #ffd70055", marginBottom: 8 }}>DRAW</div>
        : <>
          <div style={{ fontFamily: "'Bebas Neue',sans-serif", fontSize: "clamp(1.2rem,4vw,1.8rem)", color: wColor, letterSpacing: ".35em", marginBottom: 4 }}>WINNER</div>
          <div style={{ fontFamily: "'Bebas Neue',sans-serif", fontSize: "clamp(2.5rem,10vw,5.5rem)", color: wColor, textShadow: `0 0 50px ${wColor}55`, marginBottom: 6, lineHeight: 1.1 }}>
            {myWin ? myName : oppName}
          </div>
        </>
      }
      <div style={{ display: "flex", gap: 32, marginBottom: 32, alignItems: "center", justifyContent: "center" }}>
        {[{ name: myName, count: votes.my, color: "#ff6b35" }, null, { name: oppName, count: votes.opp, color: "#00d4ff" }].map((p, i) =>
          p === null
            ? <div key="vs" style={{ fontFamily: "'Bebas Neue',sans-serif", fontSize: "1.6rem", color: "#1e1e33" }}>VS</div>
            : <div key={p.name} style={{ textAlign: "center" }}>
              <div style={{ color: p.color, fontWeight: 700, fontSize: "0.85rem", marginBottom: 4 }}>{p.name}</div>
              <div style={{ fontFamily: "'Bebas Neue',sans-serif", fontSize: "3rem", color: p.color, textShadow: `0 0 20px ${p.color}44` }}>{p.count}</div>
              <div style={{ fontSize: "0.7rem", color: "#333355" }}>票</div>
            </div>
        )}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, width: "100%", maxWidth: 660, marginBottom: 36 }}>
        <div><div style={{ fontSize: "0.75rem", color: "#ff6b35", marginBottom: 8 }}>{myName}の作品</div><MediaCard url={myUrl} color="#ff6b35" /></div>
        <div><div style={{ fontSize: "0.75rem", color: "#00d4ff", marginBottom: 8 }}>{oppName}の作品</div><MediaCard url={oppUrl} color="#00d4ff" /></div>
      </div>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", justifyContent: "center" }}>
        <button onClick={onRematch} style={{ background: "linear-gradient(135deg,#ff6b35,#ff2200)", border: "none", borderRadius: 50, padding: "15px 48px", fontSize: "1.05rem", fontFamily: "'Bebas Neue',sans-serif", letterSpacing: ".2em", color: "#fff", cursor: "pointer", boxShadow: "0 0 35px rgba(255,107,53,.4)" }}>⚔️ 再戦する</button>
        <button onClick={onEnd} style={{ background: "transparent", border: "2px solid #222235", borderRadius: 50, padding: "15px 48px", fontSize: "1.05rem", fontFamily: "'Bebas Neue',sans-serif", letterSpacing: ".2em", color: "#444466", cursor: "pointer" }}>終了</button>
      </div>
    </div>
  );
}

// ── HISTORY ──────────────────────────────────────────────────────
function HistoryScreen({ history, onBack }) {
  const [selected, setSelected] = useState(null);
  const btnBase = { background: "transparent", border: "1px solid #222235", borderRadius: 8, padding: "6px 14px", color: "#6666aa", cursor: "pointer", fontSize: "0.82rem" };
  const thumbIcon = (url) => { const t = detectMedia(url); if (!url) return "📭"; if (t === "youtube") return "🎬"; if (t === "audio") return "🎵"; return "🔗"; };

  if (selected !== null) {
    const b = history[selected];
    const myWin = b.votes.my > b.votes.opp;
    const draw = b.votes.my === b.votes.opp;
    const label = draw ? "DRAW" : myWin ? "WIN" : "LOSE";
    const rc = draw ? "#ffd700" : myWin ? "#55cc77" : "#ff4444";
    return (
      <div style={{ minHeight: "100vh", background: "#07070d", color: "#e8e8f0", display: "flex", flexDirection: "column" }}>
        <div style={{ background: "#090912", borderBottom: "1px solid #181828", padding: "12px 20px", display: "flex", alignItems: "center", gap: 16 }}>
          <button onClick={() => setSelected(null)} style={btnBase}>← 一覧</button>
          <div style={{ fontFamily: "'Bebas Neue',sans-serif", fontSize: "1.1rem", color: "#888899", letterSpacing: ".1em" }}>対戦詳細</div>
          <div style={{ marginLeft: "auto", fontFamily: "'Bebas Neue',sans-serif", fontSize: "1.4rem", color: rc }}>{label}</div>
        </div>
        <div style={{ flex: 1, padding: "20px 16px", maxWidth: 700, margin: "0 auto", width: "100%" }}>
          <div style={{ display: "flex", gap: 16, marginBottom: 20, flexWrap: "wrap", fontSize: "0.8rem", color: "#555577" }}>
            <span>📅 {fmtDate(b.date)}</span><span>⚔️ vs {b.oppName}</span>
            <span style={{ color: "#ff6b35" }}>🔥 {b.votes.my}票</span>
            <span style={{ color: "#00d4ff" }}>💧 {b.votes.opp}票</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 24 }}>
            <div>
              <div style={{ fontSize: "0.75rem", color: "#ff6b35", marginBottom: 8, fontWeight: 700 }}>あなたの投稿</div>
              <MediaCard url={b.myUrl} color="#ff6b35" />
              {b.myUrl && <a href={b.myUrl} target="_blank" rel="noopener noreferrer" style={{ color: "#333355", fontSize: "0.68rem", wordBreak: "break-all", display: "block", marginTop: 6 }}>{b.myUrl}</a>}
            </div>
            <div>
              <div style={{ fontSize: "0.75rem", color: "#00d4ff", marginBottom: 8, fontWeight: 700 }}>{b.oppName} の投稿</div>
              <MediaCard url={b.oppUrl} color="#00d4ff" />
              {b.oppUrl && <a href={b.oppUrl} target="_blank" rel="noopener noreferrer" style={{ color: "#333355", fontSize: "0.68rem", wordBreak: "break-all", display: "block", marginTop: 6 }}>{b.oppUrl}</a>}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "#07070d", color: "#e8e8f0", display: "flex", flexDirection: "column" }}>
      <div style={{ background: "#090912", borderBottom: "1px solid #181828", padding: "12px 20px", display: "flex", alignItems: "center", gap: 16 }}>
        <button onClick={onBack} style={btnBase}>← ホーム</button>
        <div style={{ fontFamily: "'Bebas Neue',sans-serif", fontSize: "1.3rem", color: "#ff6b35", letterSpacing: ".1em" }}>対戦履歴</div>
        <div style={{ marginLeft: "auto", fontSize: "0.78rem", color: "#333355" }}>{history.length}件</div>
      </div>
      <div style={{ flex: 1, padding: "16px", maxWidth: 700, margin: "0 auto", width: "100%", boxSizing: "border-box" }}>
        {history.length === 0
          ? <div style={{ textAlign: "center", color: "#333355", marginTop: 80 }}><div style={{ fontSize: "2.5rem", marginBottom: 12 }}>📋</div><div>まだ対戦履歴がありません</div></div>
          : <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {[...history].reverse().map((b, ri) => {
              const i = history.length - 1 - ri;
              const myWin = b.votes.my > b.votes.opp;
              const draw = b.votes.my === b.votes.opp;
              const label = draw ? "DRAW" : myWin ? "WIN" : "LOSE";
              const rc = draw ? "#ffd700" : myWin ? "#55cc77" : "#ff4444";
              return (
                <div key={b.date} onClick={() => setSelected(i)}
                  style={{ background: "#0a0a14", border: "1px solid #181828", borderRadius: 12, padding: "14px 16px", cursor: "pointer", display: "flex", alignItems: "center", gap: 14 }}
                  onMouseEnter={e => e.currentTarget.style.borderColor = "#2a2a4a"}
                  onMouseLeave={e => e.currentTarget.style.borderColor = "#181828"}>
                  <div style={{ fontFamily: "'Bebas Neue',sans-serif", fontSize: "1rem", color: rc, letterSpacing: ".1em", minWidth: 44, textAlign: "center", background: rc + "18", borderRadius: 8, padding: "4px 8px" }}>{label}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: "0.88rem", marginBottom: 3 }}>vs {b.oppName}</div>
                    <div style={{ fontSize: "0.72rem", color: "#444466" }}>{fmtDate(b.date)}</div>
                  </div>
                  <div style={{ fontSize: "0.82rem", textAlign: "right" }}>
                    <span style={{ color: "#ff6b35" }}>{b.votes.my}</span>
                    <span style={{ color: "#333355", margin: "0 4px" }}>:</span>
                    <span style={{ color: "#00d4ff" }}>{b.votes.opp}</span>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    {[{ url: b.myUrl, c: "#ff6b35" }, { url: b.oppUrl, c: "#00d4ff" }].map(({ url, c }, j) => (
                      <div key={j} style={{ width: 44, height: 36, borderRadius: 6, overflow: "hidden", border: `1px solid ${url ? c + "55" : "#1e1e2e"}`, background: "#060610", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                        {detectMedia(url) === "image"
                          ? <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                          : <span style={{ fontSize: "1rem" }}>{thumbIcon(url)}</span>}
                      </div>
                    ))}
                  </div>
                  <span style={{ color: "#333355", fontSize: "0.8rem" }}>›</span>
                </div>
              );
            })}
          </div>
        }
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
// ── MAIN APP（Firebase対応）
// ══════════════════════════════════════════════════════════════════
export default function App() {
  const sessionRef = useRef(getSession());
  const { userId, name: myName } = sessionRef.current;

  const [phase, setPhase] = useState("home");
  const [battleId, setBattleId] = useState(null);
  const [oppName, setOppName] = useState("");
  const [myUrl, setMyUrl] = useState("");
  const [oppUrl, setOppUrl] = useState("");
  const [myInput, setMyInput] = useState("");
  const [timeLeft, setTimeLeft] = useState(CONFIG.battleDurationMs / 1000);
  const [judgeTimeLeft, setJudgeTimeLeft] = useState(CONFIG.judgingDurationMs / 1000);
  const [chat, setChat] = useState([]);
  const [chatIn, setChatIn] = useState("");
  const [votes, setVotes] = useState({ my: 0, opp: 0 });
  const [hasVoted, setHasVoted] = useState(false);
  const [history, setHistory] = useState([]);

  // Refs（クロージャ内で最新値を参照するため）
  const phaseRef = useRef("home");
  const myRoleRef = useRef(null);       // "p1" | "p2"
  const battleIdRef = useRef(null);
  const battleEndTimeRef = useRef(null);
  const judgeEndTimeRef = useRef(null);
  const hasVotedRef = useRef(false);
  const historySavedRef = useRef(false);
  const chatScrollRef = useRef(null);
  const timerIntervalRef = useRef(null);
  const waitingUnsubRef = useRef(null);

  // 履歴をlocalStorageから読み込む
  useEffect(() => {
    try {
      const s = localStorage.getItem(HISTORY_KEY);
      if (s) setHistory(JSON.parse(s));
    } catch (_) {}
  }, []);

  const saveHistory = useCallback((entry) => {
    if (historySavedRef.current) return;
    historySavedRef.current = true;
    setHistory(prev => {
      const next = [...prev, entry];
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch (_) {}
      return next;
    });
  }, []);

  // チャット自動スクロール
  useEffect(() => {
    if (chatScrollRef.current) chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
  }, [chat]);

  // ── タイマー（Firebaseのタイムスタンプから計算するので別タブOK） ──
  useEffect(() => {
    clearInterval(timerIntervalRef.current);
    timerIntervalRef.current = setInterval(() => {
      const now = Date.now();
      const p = phaseRef.current;
      const bid = battleIdRef.current;

      if (p === "battle" && battleEndTimeRef.current) {
        const remaining = Math.max(0, Math.ceil((battleEndTimeRef.current - now) / 1000));
        setTimeLeft(remaining);
        // タイムアップ → juding に移行（両プレイヤーが試みる、Firebase側で冪等）
        if (remaining === 0 && bid) {
          update(ref(db, `battles/${bid}`), { phase: "judging" }).catch(() => {});
        }
      } else if (p === "judging" && judgeEndTimeRef.current) {
        const remaining = Math.max(0, Math.ceil((judgeEndTimeRef.current - now) / 1000));
        setJudgeTimeLeft(remaining);
        if (remaining === 0 && bid) {
          update(ref(db, `battles/${bid}`), { phase: "results" }).catch(() => {});
        }
      }
    }, 500);
    return () => clearInterval(timerIntervalRef.current);
  }, []);

  // ── Firebaseバトルデータの監視 ──
  useEffect(() => {
    if (!battleId) return;

    const bRef = ref(db, `battles/${battleId}`);
    const cRef = ref(db, `battles/${battleId}/chat`);

    // バトルデータ
    const unsub1 = onValue(bRef, (snap) => {
      if (!snap.exists()) return;
      const data = snap.val();
      const role = myRoleRef.current;
      const myKey = role;              // "p1" or "p2"
      const oppKey = role === "p1" ? "p2" : "p1";

      setOppName(data[`${oppKey}Name`] || "");
      if (data[`${myKey}Url`]) setMyUrl(data[`${myKey}Url`]);
      setOppUrl(data[`${oppKey}Url`] || "");

      // タイムスタンプをrefに保存（timerが参照）
      battleEndTimeRef.current = data.battleEndTime;
      judgeEndTimeRef.current = data.judgeEndTime;

      // 票を集計（userId → "p1"|"p2" の形式）
      const voteData = data.votes || {};
      const myVotes = Object.values(voteData).filter(v => v === myKey).length;
      const oppVotes = Object.values(voteData).filter(v => v === oppKey).length;
      setVotes({ my: myVotes, opp: oppVotes });

      // フェーズ更新
      const newPhase = data.phase || "battle";
      if (newPhase !== phaseRef.current) {
        phaseRef.current = newPhase;
        setPhase(newPhase);

        if (newPhase === "results") {
          saveHistory({
            date: Date.now(),
            oppName: data[`${oppKey}Name`] || "",
            myUrl: data[`${myKey}Url`] || "",
            oppUrl: data[`${oppKey}Url`] || "",
            votes: { my: myVotes, opp: oppVotes },
          });
        }
      }
    });

    // チャット
    const unsub2 = onValue(cRef, (snap) => {
      if (!snap.exists()) { setChat([]); return; }
      const msgs = Object.entries(snap.val())
        .map(([id, m]) => ({
          ...m, id,
          type: m.senderId === "system" ? "system"
            : m.senderId === userId ? "my" : "opp",
        }))
        .sort((a, b) => a.ts - b.ts);
      setChat(msgs);
    });

    return () => { off(bRef); off(cRef); };
  }, [battleId, userId, saveHistory]);

  // ── マッチングスタート ──
  const startMatch = async () => {
    // 前回の状態をリセット
    historySavedRef.current = false;
    hasVotedRef.current = false;

    // 待機リスト・バトル参照を削除
    await remove(ref(db, `waiting/${userId}`)).catch(() => {});
    await remove(ref(db, `userBattle/${userId}`)).catch(() => {});

    // 既存の待機リスナーを解除
    if (waitingUnsubRef.current) { waitingUnsubRef.current(); waitingUnsubRef.current = null; }

    setBattleId(null); battleIdRef.current = null;
    setMyUrl(""); setOppUrl(""); setMyInput(""); setOppName("");
    setChat([]); setVotes({ my: 0, opp: 0 }); setHasVoted(false);
    setTimeLeft(CONFIG.battleDurationMs / 1000);
    setJudgeTimeLeft(CONFIG.judgingDurationMs / 1000);
    phaseRef.current = "matching";
    setPhase("matching");

    // 待機中の相手を探す
    const snap = await get(ref(db, "waiting"));
    const waiting = snap.val();
    const others = waiting
      ? Object.entries(waiting).filter(([id]) => id !== userId)
      : [];

    if (others.length > 0) {
      // ── 相手がいた → 自分がp2、バトルルームを作成 ──
      const [oppId, oppData] = others[0];
      await remove(ref(db, `waiting/${oppId}`)).catch(() => {});

      const now = Date.now();
      const newBRef = push(ref(db, "battles"));
      const newBId = newBRef.key;

      await set(newBRef, {
        p1Id: oppId, p1Name: oppData.name,
        p2Id: userId, p2Name: myName,
        battleEndTime: now + CONFIG.battleDurationMs,
        judgeEndTime: now + CONFIG.battleDurationMs + CONFIG.judgingDurationMs,
        phase: "battle",
        p1Url: null, p2Url: null,
        votes: {},
      });

      // システムメッセージ
      await push(ref(db, `battles/${newBId}/chat`), {
        senderId: "system", name: "🤖 System",
        msg: `${oppData.name} vs ${myName} バトル開始！`, ts: Date.now(),
      });

      // 両者にバトルIDを通知
      await set(ref(db, `userBattle/${oppId}`), newBId);
      await set(ref(db, `userBattle/${userId}`), newBId);

      myRoleRef.current = "p2";
      battleIdRef.current = newBId;
      setMyRole("p2");
      setBattleId(newBId);
      phaseRef.current = "battle";
      setPhase("battle");

    } else {
      // ── 相手がいない → 待機列に追加 ──
      const waitRef = ref(db, `waiting/${userId}`);
      await set(waitRef, { name: myName, joinedAt: Date.now() });
      // 切断時に自動削除
      onDisconnect(waitRef).remove();

      // バトルIDが割り当てられるのを待つ
      const ubRef = ref(db, `userBattle/${userId}`);
      const ubUnsub = onValue(ubRef, (s) => {
        if (s.exists()) {
          off(ubRef);
          waitingUnsubRef.current = null;
          const newBId = s.val();
          myRoleRef.current = "p1";
          battleIdRef.current = newBId;
          setMyRole("p1");
          setBattleId(newBId);
          phaseRef.current = "battle";
          setPhase("battle");
        }
      });
      waitingUnsubRef.current = () => off(ubRef);
    }
  };

  // ── メディア投稿 ──
  const submitMedia = async () => {
    if (!myInput.trim() || !battleId) return;
    const urlKey = `${myRoleRef.current}Url`;
    await update(ref(db, `battles/${battleId}`), { [urlKey]: myInput.trim() });
    await push(ref(db, `battles/${battleId}/chat`), {
      senderId: userId, name: myName,
      msg: "メディアを投稿しました！", ts: Date.now(),
    });
    setMyUrl(myInput.trim());
    setMyInput("");
  };

  // ── チャット送信 ──
  const sendChat = async () => {
    if (!chatIn.trim() || !battleId) return;
    await push(ref(db, `battles/${battleId}/chat`), {
      senderId: userId, name: myName, msg: chatIn, ts: Date.now(),
    });
    setChatIn("");
  };

  // ── 投票 ──
  const vote = async (side) => {
    if (hasVotedRef.current || !battleId) return;
    hasVotedRef.current = true;
    setHasVoted(true);
    const myKey = myRoleRef.current;
    const oppKey = myKey === "p1" ? "p2" : "p1";
    const target = side === "my" ? myKey : oppKey;
    await set(ref(db, `battles/${battleId}/votes/${userId}`), target);
    await push(ref(db, `battles/${battleId}/chat`), {
      senderId: userId, name: myName,
      msg: `${side === "my" ? myName : oppName} に投票しました`, ts: Date.now(),
    });
  };

  return (
    <div style={{ fontFamily: "'Noto Sans JP',sans-serif", background: "#07070d", minHeight: "100vh", color: "#e8e8f0" }}>
      <link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Noto+Sans+JP:wght@400;700&display=swap" rel="stylesheet" />
      {phase === "home" && <Home onStart={startMatch} onHistory={() => setPhase("history")} historyCount={history.length} myName={myName} />}
      {phase === "matching" && <Matching />}
      {(phase === "battle" || phase === "judging") && (
        <Battle
          phase={phase} myName={myName} oppName={oppName}
          myUrl={myUrl} oppUrl={oppUrl} myInput={myInput}
          setMyInput={setMyInput} submitMedia={submitMedia}
          timeLeft={timeLeft} judgeTimeLeft={judgeTimeLeft}
          chat={chat} chatScrollRef={chatScrollRef}
          chatIn={chatIn} setChatIn={setChatIn} sendChat={sendChat}
          votes={votes} hasVoted={hasVoted} vote={vote}
        />
      )}
      {phase === "results" && (
        <Results
          myName={myName} oppName={oppName}
          myUrl={myUrl} oppUrl={oppUrl}
          votes={votes} onRematch={startMatch} onEnd={() => setPhase("home")}
        />
      )}
      {phase === "history" && <HistoryScreen history={history} onBack={() => setPhase("home")} />}
    </div>
  );
}
