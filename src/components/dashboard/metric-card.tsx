import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";

export function MetricCard({ label, value, note, detail, icon }: {
  label: string;
  value: ReactNode;
  note?: string;
  detail?: string;
  icon?: ReactNode;
}) {
  return <Card className="min-h-32 rounded-2xl border-border/80 shadow-sm">
    <CardContent className="flex h-full items-start justify-between gap-3 p-4 sm:p-5">
      <div className="min-w-0"><p className="text-sm font-medium text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>{note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}{detail && <p className="mt-2 text-xs text-muted-foreground">{detail}</p>}</div>
      {icon && <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground">{icon}</span>}
    </CardContent>
  </Card>;
}
