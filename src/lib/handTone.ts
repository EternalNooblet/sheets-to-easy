import type { Hand } from "./fingering";

export type HandTone = {
  accent: string;
  soft: string;
  border: string;
  on: string;
};

/** CSS custom properties shared by every chart surface. */
export function handTone(hand: Hand): HandTone {
  return hand === "right"
    ? {
        accent: "var(--hand-right)",
        soft: "var(--hand-right-bg)",
        border: "var(--hand-right-border)",
        on: "var(--hand-right-on)",
      }
    : {
        accent: "var(--hand-left)",
        soft: "var(--hand-left-bg)",
        border: "var(--hand-left-border)",
        on: "var(--hand-left-on)",
      };
}
