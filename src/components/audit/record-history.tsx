import { Changes } from "@/components/audit/changes"
import { StatusBadge } from "@/components/shared/status-badge"
import { api } from "@/lib/frappe/client"
import type { HistoryRow } from "@/lib/frappe/types"

function when(value: string) {
  return new Date(value.replace(" ", "T")).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
}

/** Every change to one record, by whom and when, folded away until opened. */
export async function RecordHistory({ doctype, name }: { doctype: string; name: string }) {
  const rows = await api<HistoryRow[]>("record_history", { params: { doctype, name } }).catch(() => null)
  if (!rows) return null
  return (
    <details className="group rounded-2xl border border-[#E3E5F1] bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3 text-sm font-medium text-[#12133D] marker:hidden">
        <span>History</span>
        <span className="text-xs font-normal text-[#6A6C8C]">{rows.length} {rows.length === 1 ? "entry" : "entries"} · <span className="group-open:hidden">show</span><span className="hidden group-open:inline">hide</span></span>
      </summary>
      <ol className="flex flex-col divide-y divide-[#F1F2F8] border-t border-[#EEF0F8] px-5">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-4">
            <div className="flex shrink-0 flex-col gap-1 sm:w-52">
              <span className="text-sm text-[#12133D]">{row.who}</span>
              <span className="text-xs text-[#6A6C8C]">{when(row.when)}</span>
            </div>
            <div className="flex flex-col gap-1">
              <StatusBadge status={row.action} className="self-start" />
              <Changes changes={row.changes} />
            </div>
          </li>
        ))}
      </ol>
    </details>
  )
}
