import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";

export function Field({ label, htmlFor, children, className, hint }: { label: string; htmlFor: string; children: ReactNode; className?: string | undefined; hint?: string | undefined }) {
  return (
    <div className={`space-y-1.5 ${className ?? ""}`}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export const selectClass =
  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring [&>option]:bg-popover";

/** Scrollable checkbox list used for picking several records. */
export function CheckList({ items, selected, onChange, empty }: {
  items: { id: string; label: string; hint?: string | null | undefined }[]; selected: string[]; onChange: (ids: string[]) => void; empty: string;
}) {
  if (items.length === 0) return <p className="rounded-md border p-3 text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="max-h-52 space-y-1 overflow-auto rounded-md border p-2">
      {items.map((it) => {
        const checked = selected.includes(it.id);
        return (
          <label key={it.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted">
            <Checkbox checked={checked} onCheckedChange={(v) => onChange(v ? [...selected, it.id] : selected.filter((s) => s !== it.id))} />
            <span className="min-w-0 flex-1 truncate">{it.label}</span>
            {it.hint && <span className="shrink-0 text-xs text-muted-foreground">{it.hint}</span>}
          </label>
        );
      })}
    </div>
  );
}
