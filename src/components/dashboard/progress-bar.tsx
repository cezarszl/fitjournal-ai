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
    <div className="flex items-center justify-between gap-3 text-sm"><span>{label}</span>{valueLabel && <span className="tabular-nums text-muted-foreground">{valueLabel}</span>}</div>
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage} aria-valuetext={valueLabel ?? `${percentage}%`} className="h-2.5 overflow-hidden rounded-full bg-secondary">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${percentage}%` }} />
    </div>
  </div>;
}
