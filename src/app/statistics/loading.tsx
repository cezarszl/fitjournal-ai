import { Card, CardContent } from "@/components/ui/card";

export default function StatisticsLoading() {
  return <main aria-busy="true" className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
    <header className="space-y-3"><p className="text-sm font-medium tracking-wide text-primary">FITJOURNAL AI</p><h1 className="text-3xl font-semibold">Loading statistics…</h1><p className="text-sm text-muted-foreground">Reading saved journal records.</p></header>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 8 }, (_, index) => <Card key={index}><CardContent className="h-28 animate-pulse p-4"><div className="h-4 w-1/2 rounded bg-muted"/><div className="mt-5 h-7 w-2/3 rounded bg-muted"/></CardContent></Card>)}</div>
    <Card><CardContent className="h-72 animate-pulse p-5"><div className="h-full rounded bg-muted/50"/></CardContent></Card>
  </main>;
}
