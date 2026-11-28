import type { Score } from "../lib/score";
import { keySignatureName } from "../lib/score";
import type { ExportLayout, ExportPageData } from "../lib/exportPages";
import type { ChartLayoutId } from "../lib/chartLayout";
import { CHART_LAYOUTS } from "../lib/chartLayout";
import { ChartBoard } from "./ChartBoard";
import { SheetMusic } from "./SheetMusic";

export function ExportPage({
  score,
  page,
  layout,
  chartStyle,
  index,
  total,
}: {
  score: Score;
  page: ExportPageData;
  layout: ExportLayout;
  chartStyle: ChartLayoutId;
  index: number;
  total: number;
}) {
  const both = layout === "both";
  const style = CHART_LAYOUTS.find((item) => item.id === chartStyle) ?? CHART_LAYOUTS[1];
  const eventCount = page.charts.reduce((sum, chart) => sum + chart.events.length, 0);

  return (
    <div
      data-export-page
      data-page-measures={page.measures.map((measure) => measure.number).join(",")}
      data-page-events={eventCount}
      data-page-style={chartStyle}
      className="export-page"
      style={{
        width: 1123,
        height: 794,
        padding: "30px 34px 22px",
        background: "#fbf8f1",
        color: "#171512",
        display: "flex",
        flexDirection: "column",
        fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 20,
          borderBottom: "1.5px solid #ded5c3",
          paddingBottom: 10,
          marginBottom: 12,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 7,
              color: "#c2410c",
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: "0.16em",
              textTransform: "uppercase",
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="M8 5v14M13 5v14M18 5v14" />
            </svg>
            Sheets to Easy
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, marginTop: 3, lineHeight: 1.15, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 700 }}>
            {score.title}
          </div>
          <div style={{ fontSize: 10.5, color: "#7b7161", marginTop: 3 }}>
            {keySignatureName(score.keyFifths)} · {score.time.beats}/{score.time.beatType} · Read from {score.source.name}
          </div>
        </div>
        <div style={{ textAlign: "right", fontSize: 10, color: "#7b7161", flex: "none", lineHeight: 1.5 }}>
          <div style={{ fontWeight: 600, color: "#2b2721" }}>
            {both ? `Sheet music + ${style.label}` : `${style.label} finger charts`}
          </div>
          <div>
            Page {index + 1} of {total}
          </div>
        </div>
      </header>

      {both ? (
        <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "500px minmax(0, 1fr)", gap: 22 }}>
          <div
            style={{
              minWidth: 0,
              border: "1px solid #e6dece",
              borderRadius: 12,
              background: "#fffdf8",
              padding: 8,
              overflow: "hidden",
            }}
          >
            <SheetMusic score={score} measures={page.measures} width={480} />
          </div>
          <div style={{ minWidth: 0, minHeight: 0, overflow: "hidden" }}>
            <ChartBoard
              charts={page.charts}
              layout={chartStyle}
              compact
              print
            />
          </div>
        </div>
      ) : (
        <div style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
          <ChartBoard charts={page.charts} layout={chartStyle} print />
        </div>
      )}

      <footer
        style={{
          marginTop: 10,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          color: "#9a8f7d",
          fontSize: 9.5,
          borderTop: "1px solid #ece4d5",
          paddingTop: 6,
        }}
      >
        <span>Made from the notes read in your sheet music</span>
        <span>sheets-to-easy · {style.label}</span>
      </footer>
    </div>
  );
}
