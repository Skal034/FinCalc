// ─────────────────────────────────────────────────────────────────────────────
// HEALTH SCORE CARD  •  Financial Health Score display with dimension breakdown
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useMemo } from "react";
import {
  TrendingUp, CreditCard, Shield, Target, PieChart, ShieldCheck,
  ArrowUp, ArrowDown, Star, ChevronDown, ChevronUp,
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

// ── Score ring using CSS conic-gradient ───────────────────────────────────────
function ScoreRing({ score, color }) {
  const pct  = (score / 100) * 100;
  const ring = {
    width: 100, height: 100, borderRadius: "50%",
    background: `conic-gradient(${color} 0% ${pct}%, var(--chip-bg) ${pct}% 100%)`,
    display: "flex", alignItems: "center", justifyContent: "center",
    flexShrink: 0,
  };
  const inner = {
    width: 78, height: 78, borderRadius: "50%",
    background: "var(--card-bg)",
    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
  };
  return (
    <div style={ring}>
      <div style={inner}>
        <span style={{ fontSize: 26, fontWeight: 900, color, lineHeight: 1 }}>{score}</span>
        <span style={{ fontSize: 9, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>/100</span>
      </div>
    </div>
  );
}

// ── Dimension row ─────────────────────────────────────────────────────────────
function DimRow({ icon: Icon, label, pts, max, tooltip }) {
  const pct   = max > 0 ? (pts / max) * 100 : 0;
  const color = pct >= 80 ? "var(--color-green)" : pct >= 40 ? "var(--color-orange)" : "var(--accent-danger)";
  return (
    <div title={tooltip} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 7 }}>
      <Icon size={13} color="var(--text-muted)" style={{ flexShrink: 0 }} />
      <span style={{ fontSize: 11, color: "var(--text-secondary)", width: 118, flexShrink: 0 }}>{label}</span>
      <div style={{ flex: 1, height: 5, borderRadius: 3, background: "var(--chip-bg)", overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: color, borderRadius: 3, transition: "width 0.6s ease" }} />
      </div>
      <span style={{ fontSize: 10, fontWeight: 700, color, width: 34, textAlign: "right", flexShrink: 0 }}>{pts}/{max}</span>
    </div>
  );
}

// ── HealthScoreCard ───────────────────────────────────────────────────────────
export default function HealthScoreCard({ scoreData, trend, xp, prevDayXp, streakDays, achievements }) {
  const [dimOpen, setDimOpen] = useState(true);

  const levelData     = useMemo(() => computeLevel(xp ?? 0), [xp]);
  const prevLevelData = useMemo(() => computeLevel(prevDayXp ?? xp ?? 0), [prevDayXp, xp]);

  if (!scoreData) return null;

  const { total, dimensions: d } = scoreData;
  const scoreColor = total >= 70 ? "var(--color-green)" : total >= 40 ? "var(--color-orange)" : "var(--accent-danger)";
  const scoreLabel = total >= 70 ? "Good" : total >= 40 ? "Fair" : "Needs Work";

  const trendAbs   = Math.abs(trend ?? 0);
  const trendPos   = (trend ?? 0) > 0;
  const trendNeg   = (trend ?? 0) < 0;
  const trendColor = trendPos ? "var(--color-green)" : trendNeg ? "var(--accent-danger)" : "var(--text-muted)";

  const unlockedCount = (achievements ?? []).length;

  // Dimension tooltip helpers
  const savTip = d.savings.valuePct != null
    ? `Savings rate: ${d.savings.valuePct}% of income (target ≥30%)`
    : "Add salary data to score this dimension";
  const dbtTip = d.debt.valuePct != null
    ? `EMI/income ratio: ${d.debt.valuePct}% (ideal <20%)`
    : "Add salary data to score this dimension";
  const emgTip = `${d.emergency.months} months of expenses covered (bank balance + emergency-tagged holdings, target: 6)`;
  const glsTip = d.goals.count > 0 ? `Average funding across ${d.goals.count} goal(s)` : "Create goals to score this dimension";
  const divTip = `${d.diversification.classes} distinct asset sub-class(es) detected (target: 5+; equity sub-categories counted separately — large, mid, small, index, etc.)`;
  const insTip = [
    d.insurance.hasHealth  ? "Health ✓" : "Health missing",
    d.insurance.hasLife    ? "Life ✓"   : "Life missing",
    d.insurance.hasVehicle ? "Vehicle ✓": "Vehicle missing",
  ].join(" · ");

  return (
    <Card style={{ marginBottom: 18 }}>
      {/* ── Header row: ring + score info + level badge ─────────────────────── */}
      <div style={{ display: "flex", gap: 18, alignItems: "flex-start", flexWrap: "wrap" }}>
        <ScoreRing score={total} color={scoreColor} />

        <div style={{ flex: 1, minWidth: 160 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4, flexWrap: "wrap" }}>
            <span style={{ fontSize: 15, fontWeight: 800, color: "var(--text-primary)" }}>Financial Health</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: scoreColor, background: `${scoreColor}18`, border: `1px solid ${scoreColor}44`, borderRadius: 6, padding: "1px 7px" }}>{scoreLabel}</span>
            {trendAbs > 0 && (
              <span style={{ display: "flex", alignItems: "center", gap: 2, fontSize: 10, fontWeight: 700, color: trendColor }}>
                {trendPos ? <ArrowUp size={10} /> : <ArrowDown size={10} />}
                {trendAbs} pts vs yesterday
              </span>
            )}
          </div>

          {/* Level + XP bar */}
          <div style={{ marginBottom: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 4 }}>
              <Star size={11} color="var(--accent-primary)" />
              <span style={{ fontSize: 11, fontWeight: 700, color: "var(--accent-primary)" }}>Lv {levelData.level} · {levelData.levelName}</span>
              <span style={{ fontSize: 10, color: "var(--text-muted)" }}>· {xp ?? 0} XP</span>
              {levelData.xpForNext && (
                <span style={{ fontSize: 10, color: "var(--text-muted)" }}>· {levelData.xpForNext - (xp ?? 0)} to next</span>
              )}
              {prevLevelData.level > levelData.level && (
                <span style={{ display: "flex", alignItems: "center", gap: 2, fontSize: 10, fontWeight: 700, color: "var(--color-orange)" }}>
                  <ArrowDown size={10} color="var(--color-orange)" />
                  Level decreased
                </span>
              )}
            </div>
            <div style={{ height: 4, borderRadius: 2, background: "var(--chip-bg)", overflow: "hidden", maxWidth: 240 }}>
              <div style={{ width: `${levelData.pct * 100}%`, height: "100%", background: "var(--accent-primary)", borderRadius: 2, transition: "width 0.5s ease" }} />
            </div>
          </div>

          {/* Streak + achievements summary */}
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            {(streakDays ?? 0) > 0 && (
              <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--text-muted)" }}>
                <Flame size={12} color={(streakDays ?? 0) >= 7 ? "var(--color-orange)" : "var(--text-muted)"} />
                {streakDays} day streak
              </span>
            )}
            {unlockedCount > 0 && (
              <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--text-muted)" }}>
                <Trophy size={12} color="var(--accent-primary)" />
                {unlockedCount} achievement{unlockedCount !== 1 ? "s" : ""}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── Dimension breakdown toggle ───────────────────────────────────────── */}
      <button
        onClick={() => setDimOpen(o => !o)}
        style={{ display: "flex", alignItems: "center", gap: 4, background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", fontSize: 10, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase", padding: "10px 0 0", marginTop: 6 }}
      >
        {dimOpen ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
        Score Breakdown
      </button>

      {dimOpen && (
        <div style={{ marginTop: 10 }}>
          <DimRow icon={TrendingUp}  label="Savings Rate"    pts={d.savings.pts}         max={d.savings.max}         tooltip={savTip} />
          <DimRow icon={CreditCard}  label="Debt Load"       pts={d.debt.pts}            max={d.debt.max}            tooltip={dbtTip} />
          <DimRow icon={Shield}      label="Emergency Fund"  pts={d.emergency.pts}       max={d.emergency.max}       tooltip={emgTip} />
          <DimRow icon={Target}      label="Goal Coverage"   pts={d.goals.pts}           max={d.goals.max}           tooltip={glsTip} />
          <DimRow icon={PieChart}    label="Diversification" pts={d.diversification.pts} max={d.diversification.max} tooltip={divTip} />
          <DimRow icon={ShieldCheck} label="Insurance"       pts={d.insurance.pts}       max={d.insurance.max}       tooltip={insTip} />
        </div>
      )}
    </Card>
  );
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
