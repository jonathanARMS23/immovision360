"use client";

import type { CSSProperties } from "react";

/**
 * Barre de progression sticky de la visite guidée.
 *
 * Spécifiée dans ROADMAP.md (Sprint 2, item 9) :
 *   `Pièce X/N · [======   ] · [⏸ Pause] [⏭ Passer] [✕ Arrêter]`
 *
 * Purement présentationnelle et générique : elle ne connaît pas le bien,
 * seulement l'index courant, le total et les callbacks de contrôle. Elle n'est
 * rendue par `TourViewer` que lorsque le mode guidé est actif.
 */
export interface GuidedTourProgressProps {
  /** Index (0-based) de la pièce courante. */
  currentIndex: number;
  /** Nombre total de pièces. */
  total: number;
  /** Nom de la pièce courante (affiché sous le compteur). */
  roomName: string;
  /** Vrai si la visite est en pause. */
  paused: boolean;
  onPauseToggle: () => void;
  onSkip: () => void;
  onStop: () => void;
}

export default function GuidedTourProgress({
  currentIndex,
  total,
  roomName,
  paused,
  onPauseToggle,
  onSkip,
  onStop,
}: GuidedTourProgressProps) {
  const safeTotal = Math.max(1, total);
  const step = Math.min(currentIndex + 1, safeTotal);
  const pct = Math.round((step / safeTotal) * 100);
  const isLast = currentIndex >= total - 1;

  return (
    <div style={styles.container} role="region" aria-label="Visite guidée en cours">
      <div style={styles.pill}>
        <div style={styles.counterBlock}>
          <span style={styles.counter}>
            Pièce {step}/{safeTotal}
          </span>
          {roomName && <span style={styles.roomName}>{roomName}</span>}
        </div>

        <div style={styles.track} aria-hidden="true">
          <div style={{ ...styles.fill, width: `${pct}%` }} />
        </div>

        <div style={styles.actions}>
          <button
            type="button"
            style={styles.btn}
            onClick={onPauseToggle}
            title={paused ? "Reprendre" : "Pause"}
            aria-label={paused ? "Reprendre la visite" : "Mettre en pause"}
          >
            {paused ? "▶" : "⏸"}
          </button>
          <button
            type="button"
            style={{ ...styles.btn, ...(isLast ? styles.btnDisabled : {}) }}
            onClick={onSkip}
            disabled={isLast}
            title="Passer à la pièce suivante"
            aria-label="Passer à la pièce suivante"
          >
            ⏭
          </button>
          <button
            type="button"
            style={{ ...styles.btn, ...styles.btnStop }}
            onClick={onStop}
            title="Arrêter la visite guidée"
            aria-label="Arrêter la visite guidée"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  container: {
    position: "fixed",
    top: "76px",
    left: 0,
    right: "var(--panel-w)",
    zIndex: 140,
    display: "flex",
    justifyContent: "center",
    pointerEvents: "none",
    padding: "0 16px",
  },
  pill: {
    pointerEvents: "auto",
    display: "flex",
    alignItems: "center",
    gap: "16px",
    background: "oklch(100% 0 0 / 0.94)",
    backdropFilter: "blur(20px)",
    border: "1px solid var(--border)",
    borderRadius: "50px",
    padding: "8px 10px 8px 20px",
    boxShadow: "0 8px 40px oklch(60% 0.010 75 / 0.16)",
    maxWidth: "min(560px, 100%)",
    width: "100%",
  },
  counterBlock: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    flexShrink: 0,
    minWidth: 0,
  },
  counter: {
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--accent)",
    letterSpacing: "0.04em",
    whiteSpace: "nowrap",
  },
  roomName: {
    fontSize: "10.5px",
    color: "var(--muted)",
    letterSpacing: "0.02em",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    maxWidth: "160px",
  },
  track: {
    flex: 1,
    minWidth: "60px",
    height: "5px",
    borderRadius: "3px",
    background: "var(--surface-3)",
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: "3px",
    background: "linear-gradient(90deg, oklch(52% 0.14 72), oklch(44% 0.11 68))",
    transition: "width 0.5s ease",
  },
  actions: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    flexShrink: 0,
  },
  btn: {
    width: "34px",
    height: "34px",
    borderRadius: "50%",
    border: "1px solid var(--border)",
    background: "var(--surface-2)",
    color: "var(--fg-2)",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "13px",
    transition: "all 0.18s",
    fontFamily: "var(--font-body)",
  },
  btnDisabled: {
    opacity: 0.4,
    cursor: "not-allowed",
  },
  btnStop: {
    color: "var(--danger)",
    borderColor: "oklch(45% 0.22 25 / 0.30)",
    background: "oklch(45% 0.22 25 / 0.07)",
  },
};
