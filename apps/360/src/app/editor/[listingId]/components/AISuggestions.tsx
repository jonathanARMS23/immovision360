"use client";

import { useCallback, useRef, useState } from "react";

/* ─── TYPES ─────────────────────────────────────────────── */

export interface Suggestion {
  type: string;
  title: string;
  content: string;
  suggestedLon: number;
  suggestedLat: number;
}

export interface AISuggestionsProps {
  apiBase: string;
  currentRoom: { id: string; name: string; panoramaUrl: string | null };
  listingDescription: string;
  existingHotspots: { title: string }[];
  onApply: (suggestion: Suggestion) => void;
  onApplyAll: (suggestions: Suggestion[]) => void;
}

type LoadState = "idle" | "loading" | "done" | "error";

/* ─── BADGE VARIANT ─────────────────────────────────────── */

function badgeVariant(type: string): "gold" | "slate" {
  const upper = type.toUpperCase();
  return upper === "PREMIUM" || upper === "VIEW" ? "gold" : "slate";
}

function typeLabel(type: string): string {
  const map: Record<string, string> = {
    PREMIUM: "Premium",
    VIEW: "Vue",
    INFO: "Info",
    DEFECT: "Défaut",
    MEASURE: "Mesure",
    FAVORITE: "Favori",
  };
  return map[type.toUpperCase()] ?? type;
}

/* ─── SKELETON CARD ─────────────────────────────────────── */

function SkeletonCard() {
  return (
    <div style={styles.skeletonCard}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
        <div style={{ ...styles.shimmerBlock, width: 52, height: 20, borderRadius: 20 }} />
      </div>
      <div style={{ ...styles.shimmerBlock, width: "70%", height: 14, marginBottom: 8 }} />
      <div style={{ ...styles.shimmerBlock, width: "100%", height: 12, marginBottom: 5 }} />
      <div style={{ ...styles.shimmerBlock, width: "85%", height: 12 }} />
    </div>
  );
}

/* ─── SUGGESTION CARD ───────────────────────────────────── */

interface SuggestionCardProps {
  suggestion: Suggestion;
  onApply: (s: Suggestion) => void;
}

function SuggestionCard({ suggestion, onApply }: SuggestionCardProps) {
  const [hovered, setHovered] = useState(false);
  const [applying, setApplying] = useState(false);
  const variant = badgeVariant(suggestion.type);

  function handleApply() {
    setApplying(true);
    onApply(suggestion);
    setTimeout(() => setApplying(false), 600);
  }

  return (
    <div
      style={{
        ...styles.card,
        ...(hovered ? styles.cardHover : {}),
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Top accent line — visible only on hover */}
      {hovered && <div style={styles.cardAccentLine} />}

      <div style={styles.cardHeader}>
        <span
          style={{
            ...styles.badge,
            ...(variant === "gold" ? styles.badgeGold : styles.badgeSlate),
          }}
        >
          {typeLabel(suggestion.type)}
        </span>
        <span style={styles.coordHint}>
          {suggestion.suggestedLon.toFixed(1)}° / {suggestion.suggestedLat.toFixed(1)}°
        </span>
      </div>

      <p style={styles.cardTitle}>{suggestion.title}</p>

      <p style={styles.cardContent}>{suggestion.content}</p>

      <button
        style={{
          ...styles.applyBtn,
          ...(applying ? styles.applyBtnApplied : {}),
        }}
        onClick={handleApply}
        aria-label={`Appliquer la suggestion : ${suggestion.title}`}
      >
        {applying ? (
          <>
            <CheckIcon />
            Appliqué
          </>
        ) : (
          <>
            <PlusIcon />
            Appliquer
          </>
        )}
      </button>
    </div>
  );
}

/* ─── MAIN COMPONENT ────────────────────────────────────── */

export default function AISuggestions({
  apiBase,
  currentRoom,
  listingDescription,
  existingHotspots,
  onApply,
  onApplyAll,
}: AISuggestionsProps) {
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  const analyze = useCallback(async () => {
    // Cancel any in-flight request
    if (abortRef.current) {
      abortRef.current.abort();
    }

    const controller = new AbortController();
    abortRef.current = controller;

    // Abort after 120 s
    const timeout = setTimeout(() => controller.abort(), 120_000);

    setLoadState("loading");
    setSuggestions([]);

    try {
      const res = await fetch(`${apiBase}/ai/suggest-hotspots`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          panoramaUrl: currentRoom.panoramaUrl,
          roomName: currentRoom.name,
          listingDescription,
          existingHotspots: existingHotspots.map((h) => h.title),
        }),
      });

      clearTimeout(timeout);

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data: unknown = await res.json();

      // Validate & coerce shape
      const raw = (Array.isArray(data) ? data : (data as { suggestions?: unknown[] }).suggestions ?? []) as unknown[];
      const parsed: Suggestion[] = raw
        .slice(0, 5)
        .filter(
          (item): item is Suggestion =>
            typeof item === "object" &&
            item !== null &&
            typeof (item as Suggestion).type === "string" &&
            typeof (item as Suggestion).title === "string" &&
            typeof (item as Suggestion).content === "string" &&
            typeof (item as Suggestion).suggestedLon === "number" &&
            typeof (item as Suggestion).suggestedLat === "number"
        );

      setSuggestions(parsed);
      setLoadState("done");
    } catch (err) {
      clearTimeout(timeout);
      if ((err as Error).name === "AbortError") return; // user triggered new analysis
      setLoadState("error");
    }
  }, [apiBase, currentRoom, listingDescription, existingHotspots]);

  return (
    <div style={styles.root}>
      {/* ── Header ───────────────────────────────────────── */}
      <div style={styles.header}>
        <div style={styles.headerLeft}>
          <span style={styles.sparkle} aria-hidden="true">✦</span>
          <span style={styles.headerTitle}>Suggestions IA</span>
        </div>

        <button
          style={{
            ...styles.analyzeBtn,
            ...(loadState === "loading" ? styles.analyzeBtnLoading : {}),
          }}
          onClick={analyze}
          disabled={loadState === "loading"}
          aria-label="Analyser cette vue pour des suggestions IA"
        >
          {loadState === "loading" ? (
            <>
              <SpinnerIcon />
              Analyse…
            </>
          ) : (
            "Analyser cette vue"
          )}
        </button>
      </div>

      {/* ── Room context strip ───────────────────────────── */}
      <div style={styles.roomStrip}>
        <span style={styles.roomDot} aria-hidden="true" />
        <span style={styles.roomName}>{currentRoom.name}</span>
        {existingHotspots.length > 0 && (
          <span style={styles.existingCount}>
            {existingHotspots.length} hotspot{existingHotspots.length > 1 ? "s" : ""} existant{existingHotspots.length > 1 ? "s" : ""}
          </span>
        )}
      </div>

      {/* ── Error banner ─────────────────────────────────── */}
      {loadState === "error" && (
        <div style={styles.errorBanner} role="alert">
          <ErrorIcon />
          <span>Analyse indisponible — vérifiez Ollama</span>
        </div>
      )}

      {/* ── Body ─────────────────────────────────────────── */}
      <div style={styles.body}>
        {loadState === "idle" && (
          <div style={styles.emptyState}>
            <div style={styles.emptyOrb} aria-hidden="true">
              <EmptySparkleIcon />
            </div>
            <p style={styles.emptyText}>
              Cliquez sur <em style={styles.emptyEm}>Analyser</em> pour obtenir des suggestions IA
            </p>
            <p style={styles.emptyHint}>
              L’IA identifie les points d’intérêt selon la pièce et l’annonce
            </p>
          </div>
        )}

        {loadState === "loading" && (
          <div style={styles.list}>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        )}

        {loadState === "done" && suggestions.length === 0 && (
          <div style={styles.emptyState}>
            <p style={styles.emptyText}>Aucune suggestion trouvée pour cette vue.</p>
            <p style={styles.emptyHint}>Essayez avec un panorama différent ou enrichissez la description.</p>
          </div>
        )}

        {loadState === "done" && suggestions.length > 0 && (
          <div style={styles.list}>
            {suggestions.map((s, i) => (
              <SuggestionCard key={`${s.title}-${i}`} suggestion={s} onApply={onApply} />
            ))}
          </div>
        )}
      </div>

      {/* ── Apply all ────────────────────────────────────── */}
      {loadState === "done" && suggestions.length > 0 && (
        <div style={styles.footer}>
          <button
            style={styles.applyAllBtn}
            onClick={() => onApplyAll(suggestions)}
            aria-label={`Appliquer les ${suggestions.length} suggestions`}
          >
            <BulkIcon />
            Appliquer tout
            <span style={styles.applyAllCount}>{suggestions.length}</span>
          </button>
        </div>
      )}
    </div>
  );
}

/* ─── ICON COMPONENTS ───────────────────────────────────── */

function PlusIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SpinnerIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ animation: "ai-spin 0.8s linear infinite" }}
    >
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeOpacity="0.25" />
      <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <style>{`@keyframes ai-spin { to { transform: rotate(360deg); } }`}</style>
    </svg>
  );
}

function ErrorIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 5v3.5M8 11v.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function EmptySparkleIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 2l1.5 4.5L18 8l-4.5 1.5L12 14l-1.5-4.5L6 8l4.5-1.5L12 2Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"
        stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round"
        fill="currentColor" fillOpacity="0.08"
      />
    </svg>
  );
}

function BulkIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3 8h10M3 4h10M3 12h6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M12 11l2 2-2 2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ─── STYLES ────────────────────────────────────────────── */
// All values derive from globals.css tokens expressed as literal equivalents
// so the component is fully portable without global scope leaking.

const ACCENT = "oklch(50% 0.13 72)";
const ACCENT_DIM = "oklch(50% 0.13 72 / 0.09)";
const FG = "oklch(15% 0.015 55)";
const FG2 = "oklch(35% 0.012 55)";
const MUTED = "oklch(55% 0.010 65)";
const BORDER = "oklch(88% 0.012 75)";
const BORDER2 = "oklch(78% 0.012 75)";
const SURFACE2 = "oklch(96% 0.007 80)";
const DANGER = "oklch(45% 0.22 25)";
const PLATINUM = "oklch(56% 0.06 70)";

const styles: Record<string, React.CSSProperties> = {
  root: {
    display: "flex",
    flexDirection: "column",
    height: "100%",
    overflow: "hidden",
  },

  /* ── Header ─── */
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "18px 24px 14px",
    borderBottom: `1px solid ${BORDER}`,
    flexShrink: 0,
    gap: 10,
  },
  headerLeft: {
    display: "flex",
    alignItems: "center",
    gap: 8,
  },
  sparkle: {
    color: ACCENT,
    fontSize: 14,
    lineHeight: 1,
    fontStyle: "normal",
  },
  headerTitle: {
    fontFamily: "'Cormorant Garamond', Garamond, Georgia, serif",
    fontSize: 17,
    fontWeight: 400,
    color: FG,
    letterSpacing: "0.02em",
    lineHeight: 1,
  },
  analyzeBtn: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "7px 14px",
    fontSize: 11.5,
    fontFamily: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif",
    letterSpacing: "0.04em",
    color: ACCENT,
    background: ACCENT_DIM,
    border: `1px solid oklch(50% 0.13 72 / 0.28)`,
    borderRadius: 20,
    cursor: "pointer",
    transition: "all 0.2s",
    whiteSpace: "nowrap",
    flexShrink: 0,
  },
  analyzeBtnLoading: {
    opacity: 0.7,
    cursor: "default",
  },

  /* ── Room strip ─── */
  roomStrip: {
    display: "flex",
    alignItems: "center",
    gap: 7,
    padding: "8px 24px",
    background: `oklch(50% 0.13 72 / 0.05)`,
    borderBottom: `1px solid oklch(50% 0.13 72 / 0.10)`,
    flexShrink: 0,
  },
  roomDot: {
    width: 5,
    height: 5,
    borderRadius: "50%",
    background: ACCENT,
    display: "inline-block",
    flexShrink: 0,
  },
  roomName: {
    fontSize: 11,
    color: ACCENT,
    letterSpacing: "0.05em",
    textTransform: "uppercase",
    fontFamily: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif",
    flex: 1,
  },
  existingCount: {
    fontSize: 10,
    color: MUTED,
    letterSpacing: "0.04em",
    fontFamily: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif",
  },

  /* ── Error banner ─── */
  errorBanner: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    margin: "12px 24px 0",
    padding: "9px 14px",
    background: `oklch(45% 0.22 25 / 0.07)`,
    border: `1px solid oklch(45% 0.22 25 / 0.22)`,
    borderRadius: 8,
    fontSize: 12,
    color: DANGER,
    fontFamily: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif",
    flexShrink: 0,
  },

  /* ── Body / scroll area ─── */
  body: {
    flex: 1,
    overflowY: "auto",
    padding: "16px 24px",
    minHeight: 0,
  },

  /* ── List ─── */
  list: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },

  /* ── Suggestion card ─── */
  card: {
    position: "relative",
    background: "oklch(100% 0 0)",
    border: `1px solid ${BORDER}`,
    borderRadius: 10,
    padding: "14px 16px",
    overflow: "hidden",
    transition: "border-color 0.2s, box-shadow 0.2s",
  },
  cardHover: {
    borderColor: `oklch(50% 0.13 72 / 0.40)`,
    boxShadow: `0 4px 20px oklch(50% 0.13 72 / 0.08)`,
  },
  cardAccentLine: {
    position: "absolute",
    top: 0,
    left: "15%",
    right: "15%",
    height: 1,
    background: `linear-gradient(90deg, transparent, ${ACCENT}, ${PLATINUM}, transparent)`,
  },
  cardHeader: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
    gap: 8,
  },
  badge: {
    fontSize: 9.5,
    fontFamily: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif",
    letterSpacing: "0.09em",
    textTransform: "uppercase",
    padding: "3px 9px",
    borderRadius: 20,
    flexShrink: 0,
  },
  badgeGold: {
    color: ACCENT,
    background: ACCENT_DIM,
    border: `1px solid oklch(50% 0.13 72 / 0.25)`,
  },
  badgeSlate: {
    color: FG2,
    background: SURFACE2,
    border: `1px solid ${BORDER}`,
  },
  coordHint: {
    fontSize: 9.5,
    color: MUTED,
    fontFamily: "'JetBrains Mono', ui-monospace, monospace",
    letterSpacing: "0.04em",
    fontVariantNumeric: "tabular-nums",
    flexShrink: 0,
  },
  cardTitle: {
    fontFamily: "'Cormorant Garamond', Garamond, Georgia, serif",
    fontSize: 16,
    fontWeight: 400,
    color: FG,
    lineHeight: 1.25,
    marginBottom: 6,
    textWrap: "balance",
  } as React.CSSProperties,
  cardContent: {
    fontSize: 12.5,
    color: FG2,
    lineHeight: 1.6,
    marginBottom: 12,
    display: "-webkit-box",
    WebkitLineClamp: 2,
    WebkitBoxOrient: "vertical",
    overflow: "hidden",
  } as React.CSSProperties,
  applyBtn: {
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    padding: "6px 13px",
    fontSize: 11,
    fontFamily: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif",
    letterSpacing: "0.04em",
    color: ACCENT,
    background: ACCENT_DIM,
    border: `1px solid oklch(50% 0.13 72 / 0.25)`,
    borderRadius: 20,
    cursor: "pointer",
    transition: "all 0.2s",
  },
  applyBtnApplied: {
    color: "oklch(40% 0.18 145)",
    background: "oklch(40% 0.18 145 / 0.08)",
    border: `1px solid oklch(40% 0.18 145 / 0.25)`,
  },

  /* ── Skeleton ─── */
  skeletonCard: {
    background: "oklch(100% 0 0)",
    border: `1px solid ${BORDER}`,
    borderRadius: 10,
    padding: "14px 16px",
  },
  shimmerBlock: {
    background: `linear-gradient(90deg, ${SURFACE2} 25%, oklch(93% 0.010 78) 50%, ${SURFACE2} 75%)`,
    backgroundSize: "200% 100%",
    borderRadius: 5,
    animation: "ai-shimmer 1.5s ease-in-out infinite",
  } as React.CSSProperties,

  /* ── Empty state ─── */
  emptyState: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: "32px 20px",
    gap: 12,
    textAlign: "center",
  },
  emptyOrb: {
    width: 52,
    height: 52,
    borderRadius: "50%",
    background: ACCENT_DIM,
    border: `1px solid oklch(50% 0.13 72 / 0.18)`,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: ACCENT,
    marginBottom: 4,
  },
  emptyText: {
    fontSize: 13.5,
    color: FG2,
    lineHeight: 1.55,
    fontFamily: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif",
    maxWidth: 260,
  },
  emptyEm: {
    color: ACCENT,
    fontStyle: "normal",
  },
  emptyHint: {
    fontSize: 11.5,
    color: MUTED,
    lineHeight: 1.5,
    fontFamily: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif",
    maxWidth: 240,
  },

  /* ── Footer ─── */
  footer: {
    padding: "12px 24px 18px",
    borderTop: `1px solid ${BORDER}`,
    flexShrink: 0,
  },
  applyAllBtn: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    width: "100%",
    padding: "10px 0",
    fontSize: 12,
    fontFamily: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif",
    letterSpacing: "0.05em",
    color: FG2,
    background: SURFACE2,
    border: `1px solid ${BORDER2}`,
    borderRadius: 8,
    cursor: "pointer",
    transition: "all 0.2s",
  },
  applyAllCount: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 20,
    height: 20,
    borderRadius: "50%",
    background: ACCENT_DIM,
    border: `1px solid oklch(50% 0.13 72 / 0.22)`,
    color: ACCENT,
    fontSize: 10,
    fontVariantNumeric: "tabular-nums",
    marginLeft: 2,
  },
};

/* Global shimmer keyframe injected once */
if (typeof document !== "undefined") {
  const id = "ai-suggestions-styles";
  if (!document.getElementById(id)) {
    const style = document.createElement("style");
    style.id = id;
    style.textContent = `
      @keyframes ai-shimmer {
        0%   { background-position: 200% center; }
        100% { background-position: -200% center; }
      }
      @keyframes ai-spin {
        to { transform: rotate(360deg); }
      }
    `;
    document.head.appendChild(style);
  }
}
