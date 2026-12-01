import { UserCircle } from "@/components/icons"
import { otherCompany } from "@/components/shared/other-company"
import { FilterBar, PeriodFilter, SearchFilter } from "@/components/shared/filters"
import { PageHeader } from "@/components/shared/page-header"
import { RecordLink, RecordTable, type Column } from "@/components/shared/record-table"
import { StatusBadge } from "@/components/shared/status-badge"
import { StatusTabs } from "@/components/shared/status-tabs"
import { api, getMe } from "@/lib/frappe/client"
import { formatDate, formatKes, pageOf } from "@/lib/format"
import type { EnrolmentSummary, Page } from "@/lib/frappe/types"
import { readPeriod } from "@/lib/period"

const STATUSES = ["Pending", "Confirmed", "Declined"]

const columns: Column<EnrolmentSummary>[] = [
  { header: "Request", cell: (row) => <RecordLink href={`/enrolments/${encodeURIComponent(row.name)}`} sub={row.name}>{row.institution ?? row.contact_name}</RecordLink> },
  { header: "Type", cell: (row) => row.enrolment_type, wide: true },
  { header: "Class", cell: (row) => <RecordLink href={`/batches/${encodeURIComponent(row.training_batch ?? "")}`} sub={row.training_batch}>{row.course_name ?? row.course}</RecordLink> },
  { header: "Starts", cell: (row) => (row.start_date ? formatDate(row.start_date) : "—") },
  { header: "Places", align: "right", cell: (row) => row.participant_count },
  { header: "Fees", align: "right", cell: (row) => formatKes(row.total_fee) },
  { header: "Received", cell: (row) => (row.creation ? formatDate(row.creation.slice(0, 10)) : "—"), wide: true },
  { header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
]

export default async function EnrolmentsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams
  const { page, start, limit } = pageOf(params)
  const me = await getMe()
  const away = otherCompany(me, "training", "Enrolments")
  if (away) return away
  const chosen = readPeriod(params)
  // Pending first: that's the work waiting. "All" is one click away.
  const status = params.status === undefined ? "Pending" : params.status
  const data = await api<Page<EnrolmentSummary> & { pending: number }>("enrolments", { params: { status: status || undefined, search: params.search, from_date: chosen?.from, to_date: chosen?.to, start, limit } })
  return (
    <div>
      <PageHeader
        title="Enrolments"
        description={`Requests from the website's Training Calendar. Confirm one to add its people to the class and draft their invoice.${data.pending ? ` ${data.pending} waiting.` : ""}`}
      />
      <StatusTabs path="/enrolments" current={status} keep={params} options={[...STATUSES.map((value) => ({ value, label: value })), { value: "", label: "All" }]} />
      <FilterBar>
        <SearchFilter placeholder="Search by name, institution, email or class" />
        <PeriodFilter years={[]} defaultLabel="Classes starting any time" />
      </FilterBar>
      <RecordTable columns={columns} rows={data.rows} rowKey={(row) => row.name} empty={status === "Pending" ? "No requests waiting" : "No enrolment requests here"} emptyIcon={UserCircle} total={data.total} page={page} path="/enrolments" params={params} />
    </div>
  )
}
