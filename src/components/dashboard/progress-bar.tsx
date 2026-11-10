export function ProgressBar({ label, value, max, valueLabel, tone = "default", overTarget = false }: {
  label: string;
  value: number;
  max: number;
  valueLabel?: string;
  tone?: "default" | "protein" | "carbs" | "fat";
  overTarget?: boolean;
}) {
  const percentage = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const color = overTarget ? "bg-destructive" : tone === "protein" ? "bg-chart-protein" : tone === "carbs" ? "bg-chart-carbs" : tone === "fat" ? "bg-chart-fat" : "bg-primary";
  return <div className="space-y-2">
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm"><span className="min-w-0 flex-1">{label}</span>{valueLabel && <span className="shrink-0 whitespace-nowrap tabular-nums text-muted-foreground">{valueLabel}</span>}</div>
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage} aria-valuetext={valueLabel ?? `${percentage}%`} className="h-2.5 overflow-hidden rounded-full bg-secondary">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${percentage}%` }} />
    </div>
  </div>;
}
