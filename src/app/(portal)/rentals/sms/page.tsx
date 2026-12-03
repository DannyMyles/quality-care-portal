import { redirect } from "next/navigation"
import { ActionButton } from "@/components/forms/action-button"
import { AlertTriangle, Messages } from "@/components/icons"
import { FilterBar, SearchFilter } from "@/components/shared/filters"
import { PageHeader } from "@/components/shared/page-header"
import { RecordTable } from "@/components/shared/record-table"
import { StatusBadge } from "@/components/shared/status-badge"
import { StatusTabs } from "@/components/shared/status-tabs"
import { sendRentRemindersNow } from "@/lib/actions"
import { api, getMe } from "@/lib/frappe/client"
import { pageOf } from "@/lib/format"
import type { Page, SmsRow } from "@/lib/frappe/types"

interface Due {
  unit_title: string
  tenant_name: string
  to?: string
  message: string
  skip?: string | null
}

const when = (value: string) => new Date(value.replace(" ", "T")).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })

/** This month's rent reminders, and every SMS attempt with what happened to it. */
export default async function SmsLogPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams
  const me = await getMe()
  if (!me.can.sms_log) redirect("/no-access")
  const { page, start, limit } = pageOf(params)
  const data = await api<Page<SmsRow> & { due: Due[]; sms_problem: string | null }>("sms_log", { params: { status: params.status, search: params.search, start, limit } })
  const waiting = data.due.filter((row) => !row.skip).length
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Rent reminders"
        description="Who gets this month's rent reminder by SMS, and every message sent, with whether it arrived."
        actions={me.can.edit_rentals && waiting > 0 && <ActionButton label={`Send this month's reminders now (${waiting})`} success="Reminders sent" confirm={`Send the rent reminder SMS now to ${waiting} tenant${waiting === 1 ? "" : "s"} not yet reminded this month?`} action={sendRentRemindersNow} />}
      />
      {data.sms_problem && (
        <p role="status" className="flex items-start gap-2 rounded-xl bg-[#F5C400]/20 px-4 py-3 text-sm text-[#755A00]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          {data.sms_problem}. Reminders are logged as not sent until it&apos;s set up.
        </p>
      )}
      <section>
        <h2 className="mb-1 text-base">This month</h2>
        <RecordTable
          columns={[
            { header: "Unit", cell: (row: Due) => row.unit_title },
            { header: "Tenant", cell: (row: Due) => row.tenant_name },
            { header: "To", cell: (row: Due) => row.to ?? "—" },
            { header: "Reminder", cell: (row: Due) => (row.skip ? <span className="text-sm text-[#87000A]">{row.skip}</span> : <span className="text-sm text-[#5E6182]">{row.message}</span>), wide: true },
          ]}
          rows={data.due}
          rowKey={(row) => row.unit_title}
          empty="No occupied units with active tenants"
          emptyIcon={Messages}
        />
      </section>
      <section>
        <h2 className="mb-1 text-base">Sent</h2>
        <StatusTabs path="/rentals/sms" current={params.status} keep={params} options={[{ value: "", label: "All" }, ...["Sent", "Delivered", "Failed", "Not sent"].map((value) => ({ value, label: value }))]} />
        <FilterBar>
          <SearchFilter placeholder="Search by number, tenant or unit" />
        </FilterBar>
        <RecordTable
          columns={[
            { header: "When", cell: (row: SmsRow) => <span className="whitespace-nowrap">{when(row.creation)}</span> },
            { header: "Unit", cell: (row: SmsRow) => row.unit ?? row.kind ?? "—" },
            { header: "To", cell: (row: SmsRow) => row.recipient ?? "—" },
            { header: "Status", cell: (row: SmsRow) => <StatusBadge status={row.status} /> },
            { header: "Details", cell: (row: SmsRow) => <span className="text-sm text-[#5E6182]">{row.response}</span>, wide: true },
          ]}
          rows={data.rows}
          rowKey={(row) => row.name}
          empty="No SMS yet"
          total={data.total}
          page={page}
          path="/rentals/sms"
          params={params}
        />
      </section>
    </div>
  )
}
