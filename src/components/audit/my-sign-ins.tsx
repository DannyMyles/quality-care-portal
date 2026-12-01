import { StatusBadge } from "@/components/shared/status-badge"
import { api } from "@/lib/frappe/client"

const when = (value: string) => new Date(value.replace(" ", "T")).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })

/** The person's own recent sign-ins, so they can spot one that wasn't them. */
export async function MySignIns() {
  const rows = await api<{ when: string; action: string; from: string }[]>("my_sign_ins").catch(() => [])
  if (!rows.length) return <p className="text-sm text-[#6A6C8C]">No sign-ins recorded yet.</p>
  return (
    <ul className="flex flex-col divide-y divide-[#F1F2F8] text-sm">
      {rows.map((row, index) => (
        <li key={`${row.when}${index}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span className="flex items-center gap-2"><StatusBadge status={row.action} />{when(row.when)}</span>
          <span className="text-xs text-[#6A6C8C]">from {row.from}</span>
        </li>
      ))}
    </ul>
  )
}
