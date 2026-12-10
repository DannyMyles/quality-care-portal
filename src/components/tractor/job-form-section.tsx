import { ActionButton } from "@/components/forms/action-button"
import { CopyLink } from "@/components/forms/copy-link"
import { FormDialog, type FormField } from "@/components/forms/form-dialog"
import { Download } from "@/components/icons"
import { RecordTable } from "@/components/shared/record-table"
import { addTractorOperator, approveTractorJob, newTractorFormLink, rejectTractorJob, removeTractorOperator, removeTractorWorkType, saveTractorFormText, saveTractorWorkType, setTractorFormOpen } from "@/lib/actions"
import { formatDate, formatKes } from "@/lib/format"
import type { Page, TractorFormLink, TractorJobReport } from "@/lib/frappe/types"
import { NO_WORK } from "@/lib/tractor"

type WorkType = TractorFormLink["work_types"][number]

function workTypeFields(link: TractorFormLink, row?: WorkType): FormField[] {
  return [
    { name: "name", label: "Nature of work", required: true, full: true, initial: row?.name ?? "", hint: "As the operator sees it, such as Transport." },
    { name: "charge_basis", label: "Charged by", type: "select", required: true, options: [...link.bases.map((value) => ({ value, label: value })), { value: NO_WORK, label: "No work (nothing billed)" }], initial: row ? row.basis || NO_WORK : "" },
    { name: "item", label: "Bill as", type: "lookup", lookup: "hire_item", initial: row?.item ?? "", hint: "The item on the invoice. Leave blank to choose when approving." },
  ]
}

function approveFields(row: TractorJobReport, link: TractorFormLink): FormField[] {
  const item = link.work_types.find((type) => type.name === row.nature_of_work)?.item ?? ""
  const rate = row.rate || (row.quantity ? Math.round((row.amount_charged / row.quantity) * 100) / 100 : row.amount_charged)
  return [
    row.customer_name
      ? { name: "customer", label: "Customer", type: "lookup", lookup: "customer", full: true, hint: `Leave blank to use ${row.customer_name}: the customer with that name, or a new one.` }
      : { name: "customer", label: "Customer", type: "lookup", lookup: "customer", full: true, required: true, hint: "The operator didn't name the customer, so choose who to bill." },
    { name: "hire_date", label: "Date", type: "date", required: true, initial: row.hire_date },
    { name: "location", label: "Location", initial: row.location ?? "" },
    { name: "item", label: "Bill as", type: "lookup", lookup: "hire_item", required: !item, initial: item, hint: item ? undefined : `Choose the item to bill ${row.nature_of_work ?? "this work"} as.` },
    { name: "charge_basis", label: "Charged by", type: "select", required: true, options: link.bases.map((value) => ({ value, label: value })), initial: row.charge_basis ?? "" },
    { name: "quantity", label: "Quantity", type: "number", required: true, initial: row.quantity || 1 },
    { name: "rate", label: "Rate (KES)", type: "number", required: true, initial: rate, hint: `The operator reported ${formatKes(row.amount_charged)} in all.` },
  ]
}

function work(row: TractorJobReport) {
  if (!row.charge_basis) return row.nature_of_work ?? "No work"
  const done = row.charge_basis ? `${row.quantity} ${row.charge_basis.toLowerCase()}` : `${row.quantity}`
  return `${row.nature_of_work ?? "Work"}: ${done}${row.rate ? ` at ${formatKes(row.rate)}` : ""}`
}

function costs(row: TractorJobReport) {
  const parts = []
  if (row.fuel_cost || row.fuel_litres) parts.push(`Fuel ${formatKes(row.fuel_cost ?? 0)}${row.fuel_litres ? ` (${row.fuel_litres} L)` : ""}`)
  if (row.extra_cost) parts.push(`Extra ${formatKes(row.extra_cost)}${row.extra_cost_for ? `: ${row.extra_cost_for}` : ""}`)
  return parts.length ? parts.join("\n") : "None"
}

/** The tractor daily report's link for operators, and the reports they've sent in, waiting to be approved. */
export function TractorJobFormSection({ link, reports }: { link: TractorFormLink; reports: Page<TractorJobReport> }) {
  return (
    <section className="mb-5 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base">Daily reports from operators{link.pending ? ` (${link.pending} to check)` : ""}</h2>
        <div className="flex flex-wrap gap-2">
          <ActionButton variant="outline" size="sm" label={link.open ? "Stop taking reports" : "Take reports again"} success={link.open ? "The form is closed" : "The form is open"} action={setTractorFormOpen.bind(null, !link.open)} />
          <ActionButton variant="outline" size="sm" label="New link" success="New link made. The old one no longer works." confirm="Make a new link? The old link stops working, so send operators the new one." action={newTractorFormLink} />
        </div>
      </div>
      <div className="grid gap-5 rounded-2xl border border-[#E3E5F1] bg-white p-5 sm:grid-cols-[auto_minmax(0,1fr)]">
        {link.url ? (
          <>
            <div className="flex flex-col items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- a generated data URL, not a file to optimise */}
              <img src={link.qr} alt="QR code for the tractor daily report form" width={150} height={150} className="rounded-lg border border-[#EEF0F8]" />
              <div className="flex flex-wrap justify-center gap-2">
                <CopyLink url={link.url} label="Copy link" copied="Form link copied. Send it to the operators." />
                <a href={link.qr} download="tractor-job-form.png" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E3E5F1] px-2.5 text-[13px] font-medium text-[#2E3094] hover:bg-[#F3F4FB]">
                  <Download className="size-4" />
                  QR code
                </a>
              </div>
            </div>
            <div className="flex flex-col gap-2 text-sm text-[#5E6182]">
              <p>
                {link.open ? null : <span className="font-medium text-[#755A00]">The form is closed, so operators can&apos;t send reports. </span>}
                Send operators this link by WhatsApp or SMS. They need no account: each day they fill in the work done, fuel and any extra cost on their phone, and it waits here until you approve it. Approving books the work as a tractor job, ready to invoice.
              </p>
              <a href={link.url} target="_blank" rel="noreferrer" className="break-all text-[#2E3094] underline underline-offset-2">{link.url}</a>
            </div>
          </>
        ) : (
          <p className="text-sm text-[#6A6C8C]">The form link needs the portal&apos;s address set on the site (portal_url).</p>
        )}
      </div>
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E3E5F1] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#12133D]">{link.title || "Untitled form"}</h3>
            <p className="text-sm whitespace-pre-line text-[#6A6C8C]">{link.intro || "No introduction."}</p>
          </div>
          <FormDialog
            title="The form's wording"
            description="What operators see at the top of the form."
            triggerLabel="Edit wording"
            submitLabel="Save"
            success="Form wording saved"
            size="sm"
            variant="outline"
            showPlus={false}
            fields={[
              { name: "title", label: "Title", required: true, full: true, initial: link.title },
              { name: "intro", label: "Introduction", type: "textarea", full: true, initial: link.intro },
            ]}
            action={saveTractorFormText}
          />
        </div>
      </div>
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E3E5F1] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#12133D]">Nature of work</h3>
            <p className="text-sm text-[#6A6C8C]">The choices operators pick from, how each is charged and what it is billed as. The form asks the cost per trip, acre and so on to match.</p>
          </div>
          <FormDialog title="Add a choice of work" triggerLabel="Add choice" submitLabel="Add" success="Choice added" size="sm" fields={workTypeFields(link)} action={saveTractorWorkType.bind(null, null)} />
        </div>
        {link.work_types.length ? (
          <ul className="flex flex-col divide-y divide-[#EEF0F8]">
            {link.work_types.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>
                  <span className="font-medium">{row.name}</span>
                  <span className="text-[#6A6C8C]">{row.basis ? ` · charged by ${row.basis.toLowerCase()}${row.item ? ` · billed as ${row.item}` : " · item chosen when approving"}` : " · no work, nothing billed"}</span>
                </span>
                <span className="flex gap-1">
                  <FormDialog title={`Change ${row.name}`} triggerLabel="Edit" submitLabel="Save" success="Choice saved" size="sm" variant="ghost" showPlus={false} fields={workTypeFields(link, row)} action={saveTractorWorkType.bind(null, row.id)} />
                  <ActionButton variant="ghost" size="sm" label="Remove" success={`${row.name} removed`} confirm={`Take ${row.name} off the form? Reports that used it keep it.`} action={removeTractorWorkType.bind(null, row.id)} />
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[#B5152A]">No choices yet, so operators can&apos;t send a report. Add at least one.</p>
        )}
      </div>
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E3E5F1] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#12133D]">Operators on the form</h3>
            <p className="text-sm text-[#6A6C8C]">Operators pick their name from this list and their phone fills in. Someone new can still type their name, and is added when you approve their report.</p>
          </div>
          <FormDialog
            title="Add an operator"
            description="They'll be able to pick their name on the daily report."
            triggerLabel="Add operator"
            submitLabel="Add"
            success="Operator added"
            size="sm"
            fields={[
              { name: "name", label: "Name", required: true },
              { name: "phone", label: "Phone", type: "tel" },
            ]}
            action={addTractorOperator}
          />
        </div>
        {link.operators.length ? (
          <ul className="flex flex-wrap gap-2">
            {link.operators.map((row) => (
              <li key={row.id} className="flex items-center gap-2 rounded-lg border border-[#E3E5F1] py-1 pr-1 pl-3 text-sm">
                <span>{row.name}{row.phone ? <span className="text-[#6A6C8C]"> · {row.phone}</span> : null}</span>
                <ActionButton variant="ghost" size="sm" label="Remove" success={`${row.name} removed from the list`} confirm={`Take ${row.name} off the list? Their past reports are kept.`} action={removeTractorOperator.bind(null, row.id)} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[#6A6C8C]">No operators yet, so the form asks them to type their name.</p>
        )}
      </div>
      {reports.rows.length > 0 && (
        <RecordTable
          columns={[
            { header: "Report", cell: (row: TractorJobReport) => <span className="flex flex-col">{formatDate(row.hire_date)}<span className="text-xs text-[#6A6C8C]">{row.name}</span></span> },
            { header: "Work", cell: (row: TractorJobReport) => <span className="flex flex-col">{work(row)}<span className="text-xs text-[#6A6C8C]">{[row.customer_name, row.customer_phone, row.location].filter(Boolean).join(" · ")}</span></span>, wide: true },
            { header: "Total", align: "right", cell: (row: TractorJobReport) => (!row.charge_basis ? "—" : formatKes(row.amount_charged)) },
            { header: "Costs", cell: (row: TractorJobReport) => <span className="max-w-xs text-sm whitespace-pre-line">{costs(row)}</span>, wide: true },
            { header: "Operator", cell: (row: TractorJobReport) => <span className="flex flex-col">{row.operator_name}<span className="text-xs text-[#6A6C8C]">{row.operator_phone ?? ""}</span></span>, wide: true },
            {
              header: "",
              cell: (row: TractorJobReport) => (
                <span className="flex flex-wrap gap-2">
                  {!row.charge_basis ? (
                    <ActionButton size="sm" label="Approve" success="Report approved" confirm="Approve this report? There was no work, so no tractor job is booked." action={approveTractorJob.bind(null, row.name, {})} />
                  ) : (
                    <FormDialog
                      title={`Approve ${row.operator_name}'s report`}
                      description="Check the details. Approving books the work as a tractor job, ready to invoice."
                      triggerLabel="Approve"
                      submitLabel="Approve"
                      success="Booked as a tractor job"
                      size="sm"
                      showPlus={false}
                      fields={approveFields(row, link)}
                      action={approveTractorJob.bind(null, row.name)}
                    />
                  )}
                  <FormDialog
                    title="Reject this report"
                    description="It won't be booked. Say why, so the operator can be told."
                    triggerLabel="Reject"
                    submitLabel="Reject"
                    success="Report rejected"
                    size="sm"
                    variant="outline"
                    showPlus={false}
                    fields={[{ name: "reason", label: "Why", type: "textarea", required: true, full: true }]}
                    action={rejectTractorJob.bind(null, row.name)}
                  />
                </span>
              ),
            },
          ]}
          rows={reports.rows}
          rowKey={(row) => row.name}
          empty="No reports waiting"
        />
      )}
      {reports.rows.length === 0 && <p className="text-sm text-[#6A6C8C]">No reports from operators are waiting. Approved work appears in the list below.</p>}
    </section>
  )
}
