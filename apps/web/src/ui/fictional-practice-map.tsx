import type { KeyboardEvent } from "react";
import type { MapPracticeItem } from "@/domain/game";
import { messages } from "./messages";

const ISLAND_SHAPES = [
  "M 28 56 C 14 39 29 16 54 19 C 68 2 93 16 99 35 C 119 44 113 72 92 79 C 75 101 42 91 28 56 Z",
  "M 22 44 C 31 24 49 17 66 25 C 83 5 109 18 108 41 C 126 56 102 80 84 75 C 65 96 39 83 22 66 C 11 58 12 48 22 44 Z",
  "M 34 25 C 52 11 71 17 81 31 C 105 19 120 43 108 59 C 112 81 83 91 68 76 C 47 95 21 76 28 57 C 15 44 20 31 34 25 Z",
  "M 20 51 C 17 29 39 15 58 24 C 75 7 103 22 101 41 C 123 44 126 70 103 77 C 87 97 63 84 51 79 C 30 91 12 73 20 51 Z",
  "M 31 38 C 42 14 66 16 78 30 C 102 16 118 37 106 56 C 118 76 94 91 75 77 C 55 95 29 81 33 63 C 16 56 18 42 31 38 Z",
  "M 24 45 C 28 22 52 13 69 27 C 91 7 116 28 103 48 C 120 67 99 87 81 74 C 67 94 39 86 41 68 C 21 67 14 54 24 45 Z",
  "M 30 28 C 50 10 73 20 78 36 C 100 21 119 42 106 60 C 112 80 83 91 67 76 C 48 93 23 76 31 59 C 14 47 17 33 30 28 Z",
  "M 21 52 C 18 31 41 16 60 25 C 76 8 103 18 104 40 C 124 53 109 78 88 75 C 70 96 44 82 39 70 C 20 76 10 62 21 52 Z",
  "M 36 23 C 57 12 73 21 82 34 C 105 20 120 45 105 60 C 113 80 86 91 69 78 C 49 94 25 75 32 59 C 16 46 21 31 36 23 Z",
  "M 23 39 C 31 17 56 17 69 30 C 89 11 114 27 105 47 C 122 62 107 83 85 75 C 71 95 43 88 42 67 C 22 68 13 51 23 39 Z",
  "M 28 54 C 15 36 34 17 53 22 C 69 5 94 17 97 37 C 120 43 115 69 96 78 C 79 95 55 84 45 75 C 26 85 12 68 28 54 Z",
  "M 33 31 C 48 13 73 18 80 35 C 101 19 120 40 107 58 C 113 79 87 90 70 77 C 49 94 24 78 31 58 C 15 49 18 36 33 31 Z",
] as const;

export function FictionalPracticeMap({
  items,
  targetId,
  selectedId,
  disabled,
  onSelect,
}: {
  items: readonly MapPracticeItem[];
  targetId: string | null;
  selectedId: string | null;
  disabled: boolean;
  onSelect: (itemId: string) => void;
}) {
  const columns = 3;
  const rows = Math.ceil(items.length / columns);
  const height = Math.max(200, rows * 180 + 20);
  return (
    <div className="practice-map-scroll">
      <svg
        className="fictional-practice-map"
        role="group"
        aria-label={messages.practice.mapLabel}
        viewBox={`0 0 900 ${height}`}
        preserveAspectRatio="xMidYMin meet"
      >
        <rect
          aria-hidden="true"
          className="practice-map-water"
          x="0"
          y="0"
          width="900"
          height={height}
          rx="30"
        />
        {items.map((item, index) => {
          const column = index % columns;
          const row = Math.floor(index / columns);
          const x = column * 290 + 20;
          const y = row * 180 + 16;
          const isTarget = item.id === targetId;
          const isSelected = item.id === selectedId;
          const stateClass =
            selectedId === null
              ? ""
              : targetId === null
                ? isSelected
                  ? "is-selected"
                  : ""
                : isSelected && isTarget
                  ? "is-correct"
                  : isSelected
                    ? "is-incorrect"
                    : isTarget
                      ? "is-answer"
                      : "";
          return (
            <g
              aria-label={messages.practice.mapTile(item.label)}
              aria-disabled={disabled}
              aria-pressed={isSelected}
              className={`fictional-map-tile ${stateClass}`}
              key={item.id}
              onClick={() => {
                if (!disabled) onSelect(item.id);
              }}
              onKeyDown={(event: KeyboardEvent<SVGGElement>) => {
                if (disabled || (event.key !== "Enter" && event.key !== " "))
                  return;
                event.preventDefault();
                onSelect(item.id);
              }}
              role="button"
              tabIndex={disabled ? -1 : 0}
              transform={`translate(${x} ${y}) scale(1.5)`}
            >
              <path
                d={ISLAND_SHAPES[index % ISLAND_SHAPES.length]}
                className="fictional-map-island"
              />
              <text
                className="fictional-map-label"
                direction="rtl"
                lengthAdjust="spacingAndGlyphs"
                textAnchor="middle"
                textLength="126"
                x="100"
                y="57"
              >
                {item.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
