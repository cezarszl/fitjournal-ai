export function ProgressBar({ label, value, max, valueLabel }: {
  label: string;
  value: number;
  max: number;
  valueLabel?: string;
}) {
  const percentage = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return <div className="space-y-2">
    <div className="flex items-center justify-between gap-3 text-sm"><span>{label}</span>{valueLabel && <span className="tabular-nums text-muted-foreground">{valueLabel}</span>}</div>
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(Math.max(value, 0), max)} className="h-2.5 overflow-hidden rounded-full bg-secondary">
      <div className="h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${percentage}%` }} />
    </div>
  </div>;
}
