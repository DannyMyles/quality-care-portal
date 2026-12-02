import { RecordHistory } from "@/components/audit/record-history"
import { FormDialog, type FormField } from "@/components/forms/form-dialog"
import { AlertTriangle } from "@/components/icons"
import { DetailList } from "@/components/shared/detail-list"
import { PageHeader } from "@/components/shared/page-header"
import { RecordTable } from "@/components/shared/record-table"
import { StatusBadge } from "@/components/shared/status-badge"
import { assignRentalTenant, endRentalTenancy, saveRentalTenant, setUnitRent, type FormValues } from "@/lib/actions"
import { api, getMe } from "@/lib/frappe/client"
import { formatDate, formatKes } from "@/lib/format"
import type { RentalTenant, RentalUnit, SmsRow, Tenancy } from "@/lib/frappe/types"

interface Detail {
  unit: RentalUnit
  tenant: RentalTenant | null
  history: Tenancy[]
  messages: SmsRow[]
}

const today = () => new Date().toISOString().slice(0, 10)
const when = (value: string) => new Date(value.replace(" ", "T")).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })

export default async function RentalUnitPage({ params }: { params: Promise<{ unit: string }> }) {
  const name = decodeURIComponent((await params).unit)
  const me = await getMe()
  const { unit, tenant, history, messages } = await api<Detail>("rental_unit", { params: { name } })
  const edit = me.can.edit_rentals
  const tenantFields: FormField[] = tenant
    ? [
        { name: "tenant_name", label: "Name", required: true, full: true, initial: tenant.tenant_name },
        { name: "phone", label: "Phone number", type: "tel", full: true, initial: tenant.phone ?? "", hint: "Kept exactly as typed. Rent reminders go to it by SMS." },
        { name: "email", label: "Email", type: "email", full: true, initial: tenant.email ?? "" },
        { name: "sms_reminders", label: "Rent reminders by SMS", type: "select", initial: tenant.sms_reminders ? "1" : "0", options: [{ value: "1", label: "On" }, { value: "0", label: "Off for this tenant" }] },
      ]
    : []
  const updateTenant = async (values: FormValues) => {
    "use server"
    return saveRentalTenant({ ...values, name: tenant?.name })
  }
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={unit.title}
        description={unit.property}
        actions={
          <>
            <StatusBadge status={unit.status} />
            {edit && (
              <FormDialog
                title={`Rent for ${unit.title}`}
                triggerLabel="Set rent"
                showPlus={false}
                variant="outline"
                success="Rent saved"
                fields={[{ name: "monthly_rent", label: "Rent a month (KES)", type: "number", initial: unit.monthly_rent ?? "", hint: "Leave blank to show it as pending configuration." }]}
                action={setUnitRent.bind(null, name)}
              />
            )}
            {edit && unit.status === "Vacant" && (
              <FormDialog
                title={`New tenant for ${unit.title}`}
                description="Choose someone already on record, or enter a new tenant."
                triggerLabel="Assign tenant"
                showPlus={false}
                success="Tenant assigned"
                fields={[
                  { name: "tenant", label: "Tenant on record", type: "lookup", lookup: "rental_tenant", full: true, hint: "Or leave blank and enter a new tenant below." },
                  { name: "tenant_name", label: "New tenant's name", full: true },
                  { name: "phone", label: "New tenant's phone", type: "tel" },
                  { name: "start_date", label: "Moved in", type: "date", hint: "Leave blank if not known." },
                  { name: "monthly_rent", label: "Rent a month (KES)", type: "number", hint: "Leave blank if not agreed yet." },
                ]}
                action={assignRentalTenant.bind(null, name)}
              />
            )}
            {edit && unit.status === "Occupied" && (
              <FormDialog
                title={`${tenant?.tenant_name ?? "The tenant"} moves out`}
                description="The tenancy is kept as history and the unit becomes vacant. Reminders to them stop."
                triggerLabel="Record move-out"
                showPlus={false}
                variant="outline"
                success="Move-out recorded"
                fields={[
                  { name: "end_date", label: "Moved out", type: "date", required: true, initial: today() },
                  { name: "notes", label: "Notes", type: "textarea", placeholder: "Deposit returned, keys collected" },
                ]}
                action={endRentalTenancy.bind(null, name)}
              />
            )}
          </>
        }
      />
      {tenant?.phone_check_needed ? (
        <p role="status" className="flex items-start gap-2 rounded-xl bg-[#EB2239]/10 px-4 py-3 text-sm text-[#87000A]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          {tenant.tenant_name}&apos;s phone number {tenant.phone} needs checking: {tenant.phone_check_reason} No rent reminder is sent until it&apos;s corrected.
        </p>
      ) : null}
      <DetailList
        rows={[
          { label: "Tenant", value: tenant?.tenant_name ?? "Vacant" },
          { label: "Phone", value: tenant?.phone },
          { label: "SMS goes to", value: tenant?.sms_number ?? (tenant ? "No valid number" : null) },
          { label: "Rent reminders", value: tenant ? (tenant.sms_reminders ? "On" : "Off for this tenant") : null },
          { label: "Rent a month", value: unit.monthly_rent ? formatKes(unit.monthly_rent, true) : "Pending configuration" },
          { label: "Email", value: tenant?.email },
        ]}
      />
      {edit && tenant && (
        <div>
          <FormDialog key={JSON.stringify(tenant)} title={`Edit ${tenant.tenant_name}`} triggerLabel="Edit tenant" showPlus={false} variant="outline" success="Tenant saved" fields={tenantFields} action={updateTenant} />
        </div>
      )}
      <section>
        <h2 className="mb-1 text-base">Tenants, past and present</h2>
        <RecordTable
          columns={[
            { header: "Tenant", cell: (row: Tenancy) => row.tenant_name },
            { header: "Status", cell: (row: Tenancy) => <StatusBadge status={row.status} /> },
            { header: "Moved in", cell: (row: Tenancy) => (row.start_date ? formatDate(row.start_date) : "Not recorded") },
            { header: "Moved out", cell: (row: Tenancy) => (row.end_date ? formatDate(row.end_date) : "—") },
            { header: "Rent", align: "right", cell: (row: Tenancy) => (row.monthly_rent ? formatKes(row.monthly_rent) : "—"), wide: true },
          ]}
          rows={history}
          rowKey={(row) => row.name}
          empty="No tenants recorded yet"
        />
      </section>
      {messages.length > 0 && (
        <section>
          <h2 className="mb-1 text-base">SMS about this unit</h2>
          <RecordTable
            columns={[
              { header: "When", cell: (row: SmsRow) => when(row.creation) },
              { header: "To", cell: (row: SmsRow) => row.recipient ?? "—" },
              { header: "Status", cell: (row: SmsRow) => <StatusBadge status={row.status} /> },
              { header: "Details", cell: (row: SmsRow) => <span className="text-sm text-[#5E6182]">{row.response}</span>, wide: true },
            ]}
            rows={messages}
            rowKey={(row) => row.name}
            empty=""
          />
        </section>
      )}
      <RecordHistory doctype="Rental Unit" name={name} />
    </div>
  )
}
