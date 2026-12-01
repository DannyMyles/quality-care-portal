import Link from "next/link"
import { redirect } from "next/navigation"
import { Changes } from "@/components/audit/changes"
import { DownloadCsv } from "@/components/forms/download-csv"
import { ShieldCheck } from "@/components/icons"
import { FilterBar, PeriodFilter, SearchFilter, SelectFilter } from "@/components/shared/filters"
import { PageHeader } from "@/components/shared/page-header"
import { RecordTable } from "@/components/shared/record-table"
import { StatusBadge } from "@/components/shared/status-badge"
import { api, getMe } from "@/lib/frappe/client"
import { pageOf } from "@/lib/format"
import type { AuditRow } from "@/lib/frappe/types"
import { readPeriod } from "@/lib/period"
import { recordPath } from "@/lib/records"

interface AuditPage {
  rows: AuditRow[]
  total: number
  options: { users: { value: string; label: string }[]; doctypes: { value: string; label: string }[]; actions: string[] }
}

const when = (value: string) => new Date(value.replace(" ", "T")).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })

/** Who did what, and when, across the system. */
export default async function AuditLogPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams
  const me = await getMe()
  if (!me.can.audit) redirect("/no-access")
  const { page, start, limit } = pageOf(params)
  const period = readPeriod(params)
  const data = await api<AuditPage>("audit_log", { params: { start, limit, user: params.user, doctype: params.record, action: params.action, search: params.search, from_date: period?.from, to_date: period?.to } })
  const csv = [["When", "Who", "Action", "Record type", "Record", "Changes"], ...data.rows.map((row) => [row.when.slice(0, 19), row.who, row.action, row.what ?? "", row.name ?? "", row.changes.map((change) => `${change.field}: ${change.old} -> ${change.new}`).join("; ")])]
  return (
    <div className="flex flex-col gap-2">
      <PageHeader
        title="Audit log"
        description="Who created, changed, submitted, cancelled or deleted what, and when, with each field's old and new value. Sign-ins and failed sign-ins too. Keys and passwords only ever show as changed."
        actions={<DownloadCsv filename="audit-log.csv" rows={csv} />}
      />
      <FilterBar>
        <SearchFilter placeholder="Search by record number or address" />
        <SelectFilter param="user" placeholder="Everyone" options={data.options.users} />
        <SelectFilter param="record" placeholder="All records" options={data.options.doctypes} />
        <SelectFilter param="action" placeholder="Every action" options={data.options.actions.map((value) => ({ value, label: value }))} />
        <PeriodFilter years={[]} defaultLabel="Any date" />
      </FilterBar>
      <RecordTable
        columns={[
          { header: "When", cell: (row: AuditRow) => <span className="whitespace-nowrap">{when(row.when)}</span> },
          { header: "Who", cell: (row: AuditRow) => row.who },
          { header: "Action", cell: (row: AuditRow) => <StatusBadge status={row.action} /> },
          {
            header: "Record",
            cell: (row: AuditRow) => {
              if (!row.name) return "—"
              const path = row.action === "Deleted" ? null : recordPath(row.doctype, row.name)
              return (
                <span className="flex flex-col">
                  {path ? <Link prefetch={false} href={path} className="font-medium text-[#2E3094] hover:underline">{row.name}</Link> : <span className="font-medium">{row.name}</span>}
                  <span className="text-xs text-[#6A6C8C]">{row.what}</span>
                </span>
              )
            },
          },
          { header: "What changed", cell: (row: AuditRow) => <Changes changes={row.changes} />, wide: true },
        ]}
        rows={data.rows}
        rowKey={(row) => row.id}
        empty="Nothing recorded for these filters"
        emptyIcon={ShieldCheck}
        total={data.total}
        page={page}
        path="/audit"
        params={params}
      />
    </div>
  )
}
