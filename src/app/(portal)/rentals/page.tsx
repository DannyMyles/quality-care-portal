import Link from "next/link"
import { redirect } from "next/navigation"
import { FormDialog } from "@/components/forms/form-dialog"
import { AlertTriangle, Building2, ReceiptText, Wallet } from "@/components/icons"
import { KpiCard } from "@/components/shared/kpi-card"
import { PageHeader } from "@/components/shared/page-header"
import { RecordTable } from "@/components/shared/record-table"
import { StatusBadge } from "@/components/shared/status-badge"
import { saveRentalProperty, saveRentalUnit } from "@/lib/actions"
import { api, getMe } from "@/lib/frappe/client"
import { formatKes } from "@/lib/format"
import type { RentalProperty, RentalUnit, RentSummary } from "@/lib/frappe/types"

interface Overview {
  properties: RentalProperty[]
  counts: { units: number; occupied: number; vacant: number; rent_pending: number; numbers_to_check: number }
  sms_problem: string | null
  reminders: { on: boolean; day: number }
  rent: RentSummary | null
}

const ordinal = (day: number) => `${day}${[11, 12, 13].includes(day % 100) ? "th" : ["th", "st", "nd", "rd"][day % 10] ?? "th"}`

/** Every property, its units, who's in each, and the rent. */
export default async function RentalsPage() {
  const me = await getMe()
  if (!me.can.rentals) redirect("/no-access")
  const data = await api<Overview>("rentals")
  const columns = [
    { header: "Unit", cell: (row: RentalUnit) => <Link prefetch={false} href={`/rentals/${encodeURIComponent(row.name)}`} className="font-medium text-[#2E3094] hover:underline">{row.unit_label === row.property ? row.title : row.unit_label}</Link> },
    { header: "Status", cell: (row: RentalUnit) => <StatusBadge status={row.status} /> },
    ...(data.rent ? [{ header: "Owed", align: "right" as const, cell: (row: RentalUnit) => (data.rent!.owed_by_unit[row.name] ? formatKes(data.rent!.owed_by_unit[row.name]) : "—") }] : []),
    { header: "Tenant", cell: (row: RentalUnit) => row.tenant?.tenant_name ?? "—" },
    {
      header: "Phone",
      cell: (row: RentalUnit) =>
        row.tenant ? (
          <span className="flex flex-col">
            {row.tenant.phone || "—"}
            {row.tenant.phone_check_needed ? <span className="text-xs font-medium text-[#B5152A]">Check this number</span> : null}
          </span>
        ) : (
          "—"
        ),
      wide: true,
    },
    { header: "Rent a month", align: "right" as const, cell: (row: RentalUnit) => (row.monthly_rent ? formatKes(row.monthly_rent) : <StatusBadge status="Pending configuration" />) },
  ]
  const add = me.can.edit_rentals ? (
    <FormDialog
      title="New property"
      triggerLabel="New property"
      trigger="add"
      success="Property added"
      fields={[
        { name: "property_name", label: "Property name", required: true, full: true },
        { name: "location", label: "Location", full: true },
        { name: "let_as_one", label: "Let as", type: "select", initial: "1", options: [{ value: "1", label: "One unit (the whole property)" }, { value: "0", label: "Several units: I'll add them" }] },
      ]}
      action={saveRentalProperty}
    />
  ) : null
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Rentals"
        description={`Properties, their units and tenants. Rent reminders go by SMS on the ${ordinal(data.reminders.day)} of each month${data.reminders.on ? "" : " (switched off)"}.`}
        actions={
          <>
            {me.can.sms_log && <Link prefetch={false} href="/rentals/sms" className="inline-flex h-9 items-center rounded-lg border border-[#E3E5F1] bg-white px-3 text-[13px] font-medium text-[#2E3094] hover:bg-[#F3F4FB]">Reminders and SMS log</Link>}
            {add}
          </>
        }
      />
      {data.sms_problem && (
        <p role="status" className="flex items-start gap-2 rounded-xl bg-[#F5C400]/20 px-4 py-3 text-sm text-[#755A00]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          {data.sms_problem}. Reminders are logged as not sent until it&apos;s set up.
        </p>
      )}
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Units" value={data.counts.units} icon={Building2} helperText={`${data.counts.occupied} occupied, ${data.counts.vacant} vacant`} />
        <KpiCard label="Vacant" value={data.counts.vacant} icon={Building2} iconTint="amber" />
        <KpiCard label="Rent to set" value={data.counts.rent_pending} icon={Building2} iconTint="cyan" helperText="Pending configuration" />
        <KpiCard label="Phone numbers to check" value={data.counts.numbers_to_check} icon={AlertTriangle} iconTint={data.counts.numbers_to_check ? "red" : "emerald"} helperText="No SMS until corrected" />
      </div>
      {data.rent && (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label={`Rent billed, ${data.rent.month}`} value={formatKes(data.rent.billed_this_month)} icon={ReceiptText} helperText={`${data.rent.billing} unit${data.rent.billing === 1 ? "" : "s"} billed monthly`} />
          <KpiCard label={`Collected, ${data.rent.month}`} value={formatKes(data.rent.collected_this_month)} icon={Wallet} iconTint="emerald" />
          <KpiCard label="Rent owed" value={formatKes(data.rent.owed)} icon={Wallet} iconTint={data.rent.owed ? "red" : "emerald"} helperText="On submitted rent invoices" />
          <KpiCard label="Drafts to check" value={data.rent.drafts} icon={ReceiptText} iconTint={data.rent.drafts ? "amber" : "emerald"} helperText="Submit them to bill the tenant" />
        </div>
      )}
      {data.properties.map((property) => (
        <section key={property.name}>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base">
              {property.name}
              {property.location && <span className="ml-2 text-sm font-normal text-[#6A6C8C]">{property.location}</span>}
            </h2>
            {me.can.edit_rentals && (
              <FormDialog
                title={`Add a unit to ${property.name}`}
                triggerLabel={`Add a unit to ${property.name}`}
                trigger="add"
                size="sm"
                variant="outline"
                success="Unit added"
                fields={[{ name: "unit_label", label: "Unit", required: true, full: true, placeholder: "Such as Shop 7" }]}
                action={async (values) => {
                  "use server"
                  return saveRentalUnit({ ...values, property: property.name })
                }}
              />
            )}
          </div>
          <RecordTable columns={columns} rows={property.units} rowKey={(row) => row.name} empty="No units yet" />
        </section>
      ))}
    </div>
  )
}
