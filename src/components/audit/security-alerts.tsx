import Link from "next/link"
import { ActionButton } from "@/components/forms/action-button"
import { ShieldCheck } from "@/components/icons"
import { StatusBadge } from "@/components/shared/status-badge"
import { markAlertSeen } from "@/lib/actions"
import { api } from "@/lib/frappe/client"
import type { Page, SecurityAlert } from "@/lib/frappe/types"
import { recordPath } from "@/lib/records"

const when = (value: string) => new Date(value.replace(" ", "T")).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })

/** Unseen security alerts, for the people allowed to see them. Nothing shows when there are none. */
export async function SecurityAlerts() {
  const data = await api<Page<SecurityAlert>>("security_alerts", { params: { seen: 0, limit: 10 } }).catch(() => null)
  if (!data || !data.rows.length) return null
  return (
    <section aria-labelledby="security-alerts" className="rounded-2xl border border-[#EB2239]/30 bg-[#EB2239]/5 p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="security-alerts" className="flex items-center gap-2 text-base text-[#87000A]">
          <ShieldCheck className="size-5" />
          Security alerts ({data.total})
        </h2>
        <Link prefetch={false} href="/audit" className="text-sm font-medium text-[#2E3094] hover:underline">Open the audit log</Link>
      </div>
      <ul className="flex flex-col gap-2">
        {data.rows.map((alert) => {
          const path = recordPath(alert.reference_doctype, alert.reference_name)
          return (
            <li key={alert.name} className="flex flex-col gap-2 rounded-xl bg-white p-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={alert.kind} />
                  <span className="text-xs text-[#6A6C8C]">{when(alert.creation)}{alert.done_by ? ` · by ${alert.done_by}` : ""}</span>
                </span>
                <p className="text-sm text-[#12133D]">{alert.message}</p>
                {path && <Link prefetch={false} href={path} className="text-xs font-medium text-[#2E3094] hover:underline">Open {alert.reference_name}</Link>}
              </div>
              <ActionButton size="sm" variant="outline" label="Mark as seen" success="Marked as seen" action={markAlertSeen.bind(null, alert.name)} />
            </li>
          )
        })}
      </ul>
    </section>
  )
}
