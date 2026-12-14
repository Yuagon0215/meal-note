import type { MealType } from "@/types/domain";

const iconPaths = {
  breakfast: "M3 20h18M3 16h18M7 16a5 5 0 0 1 10 0M12 3v3M4.9 7.9l1.45 1.45M19.1 7.9l-1.45 1.45M2 12h2M20 12h2",
  lunch: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10ZM12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4",
  dinner: "M20 15.1a8.2 8.2 0 0 1-11.1-11.1A8.4 8.4 0 1 0 20 15.1Z",
  supplement: "M6.2 19.8a4.8 4.8 0 0 1 0-6.8L13 6.2a4.8 4.8 0 1 1 6.8 6.8L13 19.8a4.8 4.8 0 0 1-6.8 0ZM9.6 9.6l6.8 6.8",
  other: "M5 12h.1m6.9 0h.1m6.9 0h.1",
} satisfies Record<MealType, string>;

export function MealSectionIcon({ type }: { type: MealType }) {
  return (
    <svg
      className="meal-section-icon"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={iconPaths[type]} />
    </svg>
  );
}
