import { PIPELINE, type Stage } from "@/lib/types";

const LABEL: Record<Stage, string> = {
  quote: "Awaiting payment", order: "Order received", artwork: "Artwork changes", proof: "Proof sent",
  production: "In production", completed: "Completed", cancelled: "Cancelled",
};
const TONE: Record<Stage, string> = {
  quote: "bg-rule/60 text-ink", order: "bg-cyan/15 text-cyan", artwork: "bg-yellow/40 text-ink", proof: "bg-magenta/10 text-magenta-dark",
  production: "bg-ink text-white", completed: "bg-ok/15 text-ok", cancelled: "bg-rule text-slate",
};

export const stageLabel = (s: Stage) => LABEL[s];

export function StagePill({ stage }: { stage: Stage }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[stage]}`}>{LABEL[stage]}</span>;
}

/** The pipeline as a progress track: QUOTE → ORDER → ARTWORK → PROOF → PRODUCTION → COMPLETED. */
export function StageTrack({ stage }: { stage: Stage }) {
  const at = PIPELINE.indexOf(stage);
  return (
    <ol className="grid grid-cols-6 gap-1" aria-label="Order progress">
      {PIPELINE.map((s, i) => (
        <li key={s} aria-current={i === at ? "step" : undefined}>
          <div className={`h-1.5 rounded-full ${i <= at ? (i === at ? "bg-magenta" : "bg-ink") : "bg-rule"}`} />
          <span className={`mt-1.5 hidden text-[11px] sm:block ${i === at ? "font-semibold text-ink" : "text-slate"}`}>{LABEL[s]}</span>
        </li>
      ))}
    </ol>
  );
}
