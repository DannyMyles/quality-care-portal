import { Calendar } from "@/components/icons"
import { otherCompany } from "@/components/shared/other-company"
import { FormDialog, type FormField } from "@/components/forms/form-dialog"
import { FilterBar, PeriodFilter, SearchFilter, SelectFilter } from "@/components/shared/filters"
import { PageHeader } from "@/components/shared/page-header"
import { RecordLink, RecordTable, type Column } from "@/components/shared/record-table"
import { StatusBadge } from "@/components/shared/status-badge"
import { StatusTabs } from "@/components/shared/status-tabs"
import { saveBatch } from "@/lib/actions"
import { api, getMe } from "@/lib/frappe/client"
import { formatDate, formatKes, pageOf } from "@/lib/format"
import type { Batch, Page } from "@/lib/frappe/types"
import { readPeriod } from "@/lib/period"

const STATUSES = ["Planned", "In Progress", "Completed", "Cancelled"]
const fields: FormField[] = [
  { name: "course", label: "Course", type: "lookup", lookup: "course", required: true, full: true, fills: { field: "standard_fee", from: "standard_rate" } },
  { name: "start_date", label: "Start date", type: "date", required: true },
  { name: "end_date", label: "End date", type: "date" },
  { name: "status", label: "Status", type: "select", required: true, initial: "Planned", options: STATUSES.map((value) => ({ value, label: value })) },
  { name: "standard_fee", label: "Standard fee (KES)", type: "number" },
  { name: "cpd_points", label: "CPD points", type: "number", hint: "Leave blank to use the course's points." },
  { name: "venue", label: "Venue" },
  { name: "trainer", label: "Lead trainer" },
  { name: "capacity", label: "Places", type: "number", hint: "Leave blank for no limit." },
  { name: "enrolment_open", label: "Website enrolment", type: "select", initial: "1", options: [{ value: "1", label: "Open" }, { value: "0", label: "Closed" }] },
]

const columns: Column<Batch>[] = [
  { header: "Code", cell: (row) => <span className="font-medium">{row.course}</span> },
  { header: "Class", cell: (row) => <RecordLink href={`/batches/${encodeURIComponent(row.name)}`} sub={row.name}>{row.course_name ?? row.course}</RecordLink> },
  { header: "Starts", cell: (row) => formatDate(row.start_date) },
  { header: "Venue", cell: (row) => row.venue ?? "—", wide: true },
  { header: "Trainer", cell: (row) => row.trainer ?? "—", wide: true },
  { header: "CPD", align: "right", cell: (row) => row.cpd_points ?? "—" },
  { header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
  { header: "Trainees", align: "right", cell: (row) => row.trainee_count ?? 0 },
  { header: "Rating", align: "right", wide: true, cell: (row) => (row.rating ? <span className={row.rating < 3 ? "font-semibold text-[#B5152A]" : undefined} title={row.rating < 3 ? "Low feedback: worth a look" : undefined}>{row.rating} / 5</span> : "—") },
  { header: "Fees", align: "right", cell: (row) => formatKes(row.total_fees) },
]

const choices = (values: string[]) => values.map((value) => ({ value, label: value }))

export default async function BatchesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams
  const { page, start, limit } = pageOf(params)
  const me = await getMe()
  const away = otherCompany(me, "training", "Classes")
  if (away) return away
  const chosen = readPeriod(params)
  const data = await api<Page<Batch> & { courses: string[]; trainers: string[]; years: string[] }>("batches", { params: { status: params.status, search: params.search, course: params.course, trainer: params.trainer, from_date: chosen?.from, to_date: chosen?.to, start, limit } })
  const add = me.can.edit_batches ? <FormDialog title="New class" triggerLabel="New class" trigger="add" success="Class created" fields={fields} action={saveBatch} goTo="/batches/{result}" /> : null
  return (
    <div>
      <PageHeader title="Classes" description="Plan a class, add trainees, then bill them and request certificates." actions={add} />
      <StatusTabs path="/batches" current={params.status} keep={params} options={[{ value: "", label: "All" }, ...STATUSES.map((value) => ({ value, label: value }))]} />
      <FilterBar>
        <SearchFilter placeholder="Search by course, venue or trainer" />
        <SelectFilter param="course" placeholder="All courses" options={choices(data.courses)} />
        <SelectFilter param="trainer" placeholder="All trainers" options={choices(data.trainers)} />
        <PeriodFilter years={data.years} defaultLabel="Starting any time" />
      </FilterBar>
      <RecordTable columns={columns} rows={data.rows} rowKey={(row) => row.name} empty="No classes here yet" emptyIcon={Calendar} emptyAction={params.status || params.search ? undefined : add} total={data.total} page={page} path="/batches" params={params} />
    </div>
  )
}
