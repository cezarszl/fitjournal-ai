import type { ReactNode } from "react";

export function PageHeader({ title, description, eyebrow, actions, className = "" }: {
  title: string;
  description?: string;
  eyebrow?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return <header className={`flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between ${className}`}>
    <div className="min-w-0 space-y-1.5">
      {eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">{eyebrow}</p>}
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
      {description && <p className="max-w-3xl text-sm text-muted-foreground sm:text-base">{description}</p>}
    </div>
    {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
  </header>;
}

export function SectionHeader({ title, description, action, id }: {
  title: string;
  description?: string;
  action?: ReactNode;
  id?: string;
}) {
  return <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
    <div className="space-y-1"><h2 id={id} className="text-lg font-semibold tracking-tight">{title}</h2>{description && <p className="max-w-3xl text-sm text-muted-foreground">{description}</p>}</div>
    {action && <div className="shrink-0">{action}</div>}
  </div>;
}
