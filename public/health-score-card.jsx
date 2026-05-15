// ─────────────────────────────────────────────────────────────────────────────
// PROGRESSION CARD  •  XP · Levels · Achievements · Streaks
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useMemo } from "react";
import {
  TrendingUp, PieChart, ShieldCheck, Shield, Target,
  Star, ChevronDown, ChevronUp,
  Zap, Trophy, Flame, Award, Heart, Sparkles, CheckCircle, Lock,
} from "lucide-react";
import { Card } from "./shared-ui";
import { ACHIEVEMENTS, LEVELS, computeLevel } from "./progression.js";

// ── Icon lookup for achievements ──────────────────────────────────────────────
const ICON_MAP = {
  Zap, Trophy, Flame, Award, Heart, Sparkles, CheckCircle,
  TrendingUp, PieChart, ShieldCheck, Shield, Target, Star,
};
function AchievementIcon({ name, size = 14, color }) {
  const Icon = ICON_MAP[name] ?? Star;
  return <Icon size={size} color={color} />;
}

// ── AchievementToast ──────────────────────────────────────────────────────────
// Pass `items` = array of achievement objects (from ACHIEVEMENTS list)
// Auto-dismiss after 4s per toast, cycling through queue
export function AchievementToast({ items, onDismiss }) {
  const [idx, setIdx] = useState(0);
  const item = items?.[idx];

  React.useEffect(() => {
    if (!item) return;
    const t = setTimeout(() => {
      if (idx < items.length - 1) setIdx(i => i + 1);
      else onDismiss?.();
    }, 4000);
    return () => clearTimeout(t);
  }, [item, idx, items, onDismiss]);

  if (!item) return null;

  const def = ACHIEVEMENTS.find(a => a.id === item) ?? { name: item, iconName: "Trophy" };

  return (
    <div style={{
      position: "fixed", bottom: 24, right: 24, zIndex: 9999,
      background: "var(--card-bg)", border: "1px solid var(--accent-primary)",
      borderRadius: "var(--radius-md)", padding: "12px 16px",
      display: "flex", alignItems: "center", gap: 10,
      boxShadow: "0 4px 24px rgba(0,0,0,0.18)",
      animation: "fadeSlideUp 0.3s ease",
      maxWidth: 280,
    }}>
      <div style={{ flexShrink: 0, width: 32, height: 32, borderRadius: "var(--radius-md)", background: `var(--accent-primary)`, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <AchievementIcon name={def.iconName} size={15} color="var(--button-text)" />
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: "var(--accent-primary)", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 1 }}>Achievement Unlocked</div>
        <div style={{ fontSize: 12, fontWeight: 800, color: "var(--text-primary)" }}>{def.name}</div>
        <div style={{ fontSize: 10, color: "var(--text-secondary)", lineHeight: 1.3 }}>{def.description}</div>
      </div>
      {items.length > 1 && (
        <div style={{ fontSize: 9, color: "var(--text-muted)", flexShrink: 0 }}>{idx + 1}/{items.length}</div>
      )}
    </div>
  );
}

// ── ProgressTab ───────────────────────────────────────────────────────────────
export function ProgressTab({ xp = 0, streakDays = 0, achievements = [] }) {
  const levelData    = useMemo(() => computeLevel(xp), [xp]);
  const unlockedSet  = useMemo(() => new Set(achievements), [achievements]);

  return (
    <>
      {/* ── XP / Level summary ─────────────────────────────────────────────── */}
      <Card style={{ marginBottom: 14 }}>
        <div style={{ fontWeight: 800, fontSize: 13, color: "var(--text-primary)", marginBottom: 14 }}>Your Progress</div>
        <div style={{ display: "flex", gap: 18, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ textAlign: "center", minWidth: 72 }}>
            <div style={{
              width: 56, height: 56, borderRadius: "50%",
              background: "var(--accent-primary)",
              display: "flex", alignItems: "center", justifyContent: "center",
              margin: "0 auto 6px",
            }}>
              <Star size={24} color="var(--button-text)" />
            </div>
            <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>Level {levelData.level}</div>
            <div style={{ fontSize: 12, fontWeight: 800, color: "var(--text-primary)" }}>{levelData.levelName}</div>
          </div>

          <div style={{ flex: 1, minWidth: 160 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{xp.toLocaleString("en-IN")} XP total</span>
              {levelData.xpForNext && (
                <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{(levelData.xpForNext - xp).toLocaleString("en-IN")} to next</span>
              )}
            </div>
            <div style={{ height: 8, borderRadius: 4, background: "var(--chip-bg)", overflow: "hidden", marginBottom: 14 }}>
              <div style={{ width: `${levelData.pct * 100}%`, height: "100%", background: "var(--accent-primary)", borderRadius: 4, transition: "width 0.5s ease" }} />
            </div>
            <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
              {streakDays > 0 && (
                <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: "var(--text-secondary)" }}>
                  <Flame size={14} color={streakDays >= 7 ? "var(--color-orange)" : "var(--text-muted)"} />
                  <span><strong style={{ color: "var(--text-primary)" }}>{streakDays}</strong> day streak</span>
                </div>
              )}
              <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: "var(--text-secondary)" }}>
                <Trophy size={14} color="var(--accent-primary)" />
                <span><strong style={{ color: "var(--text-primary)" }}>{unlockedSet.size}</strong> / {ACHIEVEMENTS.length} achievements</span>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* ── Level roadmap ──────────────────────────────────────────────────── */}
      <Card style={{ marginBottom: 14 }}>
        <div style={{ fontWeight: 800, fontSize: 13, color: "var(--text-primary)", marginBottom: 16 }}>Level Roadmap</div>
        {LEVELS.map((lv, i) => {
          const isCurrent = i === levelData.level;
          const isPast    = i < levelData.level;
          const dotColor  = isPast ? "var(--color-green)" : isCurrent ? "var(--accent-primary)" : "var(--chip-bg)";
          const lineColor = isPast ? "var(--color-green)" : "var(--chip-bg)";
          return (
            <div key={i} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 20, flexShrink: 0 }}>
                <div style={{
                  width: 20, height: 20, borderRadius: "50%",
                  background: dotColor,
                  border: `2px solid ${isCurrent ? "var(--accent-primary)" : isPast ? "var(--color-green)" : "var(--card-border)"}`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  {isPast    && <CheckCircle size={11} color="var(--button-text)" />}
                  {isCurrent && <Star size={10} color="var(--button-text)" />}
                </div>
                {i < LEVELS.length - 1 && (
                  <div style={{ width: 2, height: 24, background: lineColor, marginTop: 2 }} />
                )}
              </div>
              <div style={{ paddingBottom: i < LEVELS.length - 1 ? 14 : 0, flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 1 }}>
                  <span style={{
                    fontSize: 12, fontWeight: isCurrent ? 800 : 600,
                    color: isCurrent ? "var(--text-primary)" : isPast ? "var(--text-secondary)" : "var(--text-muted)",
                  }}>
                    Lv {i} · {lv.name}
                  </span>
                  {isCurrent && (
                    <span style={{
                      fontSize: 9, fontWeight: 700, color: "var(--accent-primary)",
                      background: "rgba(var(--accent-primary-rgb),0.12)",
                      border: "1px solid rgba(var(--accent-primary-rgb),0.3)",
                      borderRadius: 4, padding: "1px 5px",
                      textTransform: "uppercase", letterSpacing: 0.4,
                    }}>Current</span>
                  )}
                </div>
                <div style={{ fontSize: 10, color: "var(--text-muted)" }}>
                  {lv.xp.toLocaleString("en-IN")} XP required
                </div>
              </div>
            </div>
          );
        })}
      </Card>

      {/* ── Achievements gallery ────────────────────────────────────────────── */}
      <Card>
        <div style={{ fontWeight: 800, fontSize: 13, color: "var(--text-primary)", marginBottom: 4 }}>Achievements</div>
        <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 14 }}>
          {unlockedSet.size} of {ACHIEVEMENTS.length} unlocked
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(148px, 1fr))", gap: 8 }}>
          {ACHIEVEMENTS.map(a => {
            const unlocked = unlockedSet.has(a.id);
            return (
              <div key={a.id} style={{
                background: unlocked ? "rgba(var(--accent-primary-rgb),0.06)" : "var(--chip-bg)",
                border: `1px solid ${unlocked ? "rgba(var(--accent-primary-rgb),0.25)" : "var(--card-border)"}`,
                borderRadius: "var(--radius-md)",
                padding: "10px 11px",
                opacity: unlocked ? 1 : 0.6,
                transition: "opacity 0.2s",
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 6 }}>
                  <div style={{
                    width: 28, height: 28, borderRadius: "var(--radius-sm)",
                    background: unlocked ? "var(--accent-primary)" : "var(--card-border)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    flexShrink: 0,
                  }}>
                    {unlocked
                      ? <AchievementIcon name={a.iconName} size={14} color="var(--button-text)" />
                      : <Lock size={12} color="var(--text-muted)" />
                    }
                  </div>
                  <span style={{
                    fontSize: 11, fontWeight: 800, lineHeight: 1.2,
                    color: unlocked ? "var(--text-primary)" : "var(--text-muted)",
                  }}>{a.name}</span>
                </div>
                <div style={{ fontSize: 10, color: "var(--text-muted)", lineHeight: 1.4, marginBottom: 6 }}>
                  {a.description}
                </div>
                <div style={{
                  fontSize: 10, fontWeight: 700,
                  color: unlocked ? "var(--accent-primary)" : "var(--text-muted)",
                }}>+{a.xp} XP</div>
              </div>
            );
          })}
        </div>
      </Card>
    </>
  );
}
