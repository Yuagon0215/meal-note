import { formatMacro } from "@/lib/nutrition";
import { beastMacroView } from "@/lib/beast-view";

type MacroKind = "protein" | "fat" | "carbs";

function MacroIcon({ kind }: { kind: MacroKind }) {
  if (kind === "protein") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6m3-8v10m12-10v10m3-8v6M6 12h12" /></svg>;
  if (kind === "fat") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c-2 4-6 7-6 12a6 6 0 0 0 12 0c0-5-4-8-6-12Z" /></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21V5m0 4L8 6m4 7-5-3m5 7-5-3m5-5 4-3m-4 7 5-3m-5 7 5-3" /></svg>;
}

export function BeastProgress({ kind, label, current, target }: { kind: MacroKind; label: string; current: number; target: number | null }) {
  const view = beastMacroView(current, target ?? 0);
  const centerValue = formatMacro(view.target ? view.remaining : view.current);
  const aria = view.target
    ? `${label}、${formatMacro(view.current)}グラム、目標${formatMacro(view.target)}グラム、${view.complete ? `達成、${view.over > 0 ? `${formatMacro(view.over)}グラム超過` : "目標値"}` : `残り${formatMacro(view.remaining)}グラム`}、達成率${view.percentage}パーセント`
    : `${label}、摂取量${formatMacro(view.current)}グラム、当日の目標は未保存`;
  return <article className={`beast-progress ${kind}`} aria-label={aria}>
    <div className="beast-ring-wrap">
      <svg className="beast-ring-svg" viewBox="0 0 100 100" aria-hidden={!view.target || undefined}
        role={view.target ? "img" : undefined} aria-label={view.target ? `${label} ${view.percentage}%` : undefined}>
        <circle className="beast-ring-track" cx="50" cy="50" r="42" />
        {view.target > 0 && <circle className="beast-ring-value" cx="50" cy="50" r="42" pathLength="100" strokeDasharray={`${view.ratio * 100} 100`} />}
      </svg>
      <div className="beast-ring-center">
        <MacroIcon kind={kind} />
        {view.complete
          ? <strong className="complete">達成</strong>
          : <strong className={centerValue.length > 5 ? "long-value" : undefined}>{centerValue}<small>g</small></strong>}
        <span>{view.complete ? (view.over > 0 ? `+${formatMacro(view.over)}g` : "目標値") : view.target ? "残り" : "摂取量"}</span>
      </div>
    </div>
    <h2>{label}</h2>
    {view.target > 0 && <p><strong>{formatMacro(view.current)}</strong> / {formatMacro(view.target)}g</p>}
  </article>;
}
