import type { ReactNode } from "react";

export function EmptyState({ title, description, action, icon }: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return <div className="flex min-h-40 flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 px-5 py-8 text-center">
    {icon && <span aria-hidden="true" className="mb-3 grid size-10 place-items-center rounded-full bg-secondary text-secondary-foreground">{icon}</span>}
    <h3 className="font-semibold">{title}</h3>
    {description && <p className="mt-1 max-w-lg text-sm text-muted-foreground">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>;
}
