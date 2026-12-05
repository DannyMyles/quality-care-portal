import Link from "next/link"
import { RecordHistory } from "@/components/audit/record-history"
import { ActionButton } from "@/components/forms/action-button"
import { FormDialog, type FormField } from "@/components/forms/form-dialog"
import { AlertTriangle } from "@/components/icons"
import { DetailList } from "@/components/shared/detail-list"
import { PageHeader } from "@/components/shared/page-header"
import { RecordTable } from "@/components/shared/record-table"
import { StatusBadge } from "@/components/shared/status-badge"
import { assignRentalTenant, endRentalTenancy, saveRentalTenant, setUnitRent, startRentBilling, stopRentBilling, type FormValues } from "@/lib/actions"
import { api, getMe } from "@/lib/frappe/client"
import { formatDate, formatKes } from "@/lib/format"
import type { RentBilling, RentBillingOptions, RentInvoice, RentalTenant, RentalUnit, SmsRow, Tenancy } from "@/lib/frappe/types"

interface Detail {
  unit: RentalUnit
  tenant: RentalTenant | null
  history: Tenancy[]
  messages: SmsRow[]
  billing: RentBilling | null
}

function invoiceStatus(row: RentInvoice) {
  if (row.docstatus === 0) return "Draft"
  return row.outstanding_amount <= 0 ? "Paid" : row.status
}

const today = () => new Date().toISOString().slice(0, 10)
const when = (value: string) => new Date(value.replace(" ", "T")).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })

export default async function RentalUnitPage({ params }: { params: Promise<{ unit: string }> }) {
  const name = decodeURIComponent((await params).unit)
  const me = await getMe()
  const { unit, tenant, history, messages, billing } = await api<Detail>("rental_unit", { params: { name } })
  const edit = me.can.edit_rentals
  // Only someone who can set up recurring charges gets the choices; for anyone else the call is refused.
  const canStart = edit && billing && !billing.running && unit.status === "Occupied"
  const choices = canStart ? await api<RentBillingOptions>("rent_billing_options", { params: { unit: name } }).catch(() => null) : null
  const guides = choices?.customers.filter((row) => row.suggested && row.last_received).map((row) => `${row.label.replace(/ \(.*\)$/, "")} last paid ${formatKes(row.last_received!.amount, true)} on ${formatDate(row.last_received!.date)}`)
  const billingFields: FormField[] = choices
    ? [
        { name: "customer", label: "Bill to", type: "select", required: true, full: true, options: choices.customers.map(({ value, label }) => ({ value, label })), initial: choices.customers.find((row) => row.suggested)?.value ?? "", hint: "Customers from the rent sheet that match by phone or name are listed first. Their past rent stays on the same statement." },
        { name: "monthly_rent", label: "Rent a month (KES)", type: "number", required: true, initial: choices.amount ?? "", hint: guides?.length ? `As a guide: ${guides.join("; ")}.` : undefined },
        { name: "rent_item", label: "Rent type", type: "select", required: true, options: choices.rent_items.map((value) => ({ value, label: value })), initial: choices.rent_item ?? "" },
        { name: "first_month", label: "First month billed", type: "date", required: true, initial: choices.first_month, hint: "Not before this month: earlier rent is in the books from the rent sheet." },
        { name: "day_of_month", label: "Invoice drafted on day", type: "number", required: true, initial: 1, hint: "1 to 28." },
      ]
    : []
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
      {billing && (
        <section className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base">Rent billing</h2>
            <div className="flex flex-wrap gap-2">
              {choices && (
                <FormDialog
                  title={`Bill ${tenant?.tenant_name ?? "the tenant"}'s rent monthly`}
                  description="An invoice is drafted each month on the day you choose, for accounts to check and submit. Once submitted, it can be paid through Pay Now, M-Pesa or recorded."
                  triggerLabel="Start billing"
                  submitLabel="Start billing"
                  showPlus={false}
                  success="Billing started"
                  fields={billingFields}
                  action={startRentBilling.bind(null, name)}
                />
              )}
              {edit && billing.running && (
                <ActionButton variant="outline" label="Stop billing" success="Billing stopped" confirm={`Stop drafting rent invoices for ${unit.title}? Invoices already made are kept. Moving the tenant out stops billing too.`} action={stopRentBilling.bind(null, name)} />
              )}
            </div>
          </div>
          {billing.charge && billing.running ? (
            <DetailList
              rows={[
                { label: "Billed to", value: billing.charge.customer_name },
                { label: "Rent a month", value: formatKes(billing.charge.amount, true) },
                { label: "Invoice drafted on", value: `Day ${billing.charge.day_of_month} of each month` },
                { label: "Next invoice", value: billing.charge.next_date ? formatDate(billing.charge.next_date) : "—" },
                { label: "Owed now", value: formatKes(billing.owed, true) },
                { label: "Drafts to check", value: billing.drafts ? String(billing.drafts) : "None" },
              ]}
            />
          ) : (
            <p className="rounded-xl border border-[#ECEEF7] bg-white px-4 py-3 text-sm text-[#6A6C8C]">
              {unit.status === "Vacant" ? "No tenant, so no rent is billed." : "This tenant's rent isn't billed yet."}
              {billing.charge && !billing.running ? " Billing was stopped." : ""}
            </p>
          )}
          {billing.invoices.length > 0 && (
            <RecordTable
              columns={[
                { header: "Invoice", cell: (row: RentInvoice) => (me.can.invoices ? <Link prefetch={false} href={`/invoices/${encodeURIComponent(row.name)}`} className="font-medium text-[#2E3094] hover:underline">{row.name}</Link> : row.name) },
                { header: "Date", cell: (row: RentInvoice) => formatDate(row.posting_date) },
                { header: "Amount", align: "right", cell: (row: RentInvoice) => formatKes(row.grand_total) },
                { header: "Owed", align: "right", cell: (row: RentInvoice) => (row.docstatus === 1 ? formatKes(row.outstanding_amount) : "—") },
                { header: "Status", cell: (row: RentInvoice) => <StatusBadge status={invoiceStatus(row)} /> },
              ]}
              rows={billing.invoices}
              rowKey={(row) => row.name}
              empty=""
            />
          )}
        </section>
      )}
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
