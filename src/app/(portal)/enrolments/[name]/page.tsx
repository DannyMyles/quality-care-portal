import Link from "next/link"
import { RecordHistory } from "@/components/audit/record-history"
import { ActionButton } from "@/components/forms/action-button"
import { FormDialog } from "@/components/forms/form-dialog"
import { DetailList } from "@/components/shared/detail-list"
import { otherCompany } from "@/components/shared/other-company"
import { PageHeader } from "@/components/shared/page-header"
import { RecordLink, RecordTable } from "@/components/shared/record-table"
import { StatusBadge } from "@/components/shared/status-badge"
import { confirmEnrolment, declineEnrolment } from "@/lib/actions"
import { api, getMe } from "@/lib/frappe/client"
import { formatDate, formatKes } from "@/lib/format"
import type { EnrolmentDetail } from "@/lib/frappe/types"

export default async function EnrolmentPage({ params }: { params: Promise<{ name: string }> }) {
  const name = decodeURIComponent((await params).name)
  const me = await getMe()
  const away = otherCompany(me, "training", "Enrolments")
  if (away) return away
  const e = await api<EnrolmentDetail>("class_enrolment", { params: { name } })
  const who = e.institution ?? e.contact_name
  const tooMany = e.places_left !== null && e.participant_count > e.places_left
  const classGone = e.class && ["Completed", "Cancelled"].includes(e.class.status)
  const namesToFollow = Math.max(e.participant_count - e.participants.length, 0)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={who}
        description={`${name} · ${e.participant_count} place${e.participant_count === 1 ? "" : "s"} on ${e.course_name ?? e.course}${e.start_date ? `, starting ${formatDate(e.start_date)}` : ""}`}
        actions={
          <>
            <StatusBadge status={e.status} />
            {e.can_decide && !classGone && (
              <ActionButton
                label="Confirm"
                success="Confirmed: trainees added and invoice drafted"
                confirm={`Confirm ${e.participant_count} place${e.participant_count === 1 ? "" : "s"} for ${who}? They're added to the class and a draft invoice for ${formatKes(e.total_fee)} is made. ${e.contact_name} is emailed that the place is confirmed.`}
                action={confirmEnrolment.bind(null, name)}
              />
            )}
            {e.can_decide && (
              <FormDialog
                title={`Decline ${name}`}
                description={`${e.contact_name} is emailed that we can't offer a place, with your reason if you give one.`}
                triggerLabel="Decline"
                submitLabel="Decline request"
                showPlus={false}
                variant="outline"
                success="Request declined"
                fields={[{ name: "reason", label: "Reason (sent to them)", type: "textarea", full: true, placeholder: "e.g. This class is full. The next one starts on …" }]}
                action={declineEnrolment.bind(null, name)}
              />
            )}
          </>
        }
      />

      {e.status === "Pending" && (tooMany || classGone) && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {classGone
            ? `This class is ${e.class?.status.toLowerCase()}, so nobody can be added. Decline the request and suggest another date.`
            : `The class has ${e.places_left} place${e.places_left === 1 ? "" : "s"} left, but this request needs ${e.participant_count}. Raise the class's places or decline.`}
        </div>
      )}
      {e.status === "Pending" && namesToFollow > 0 && (
        <div className="rounded-2xl border border-[#E3E5F1] bg-[#F3F4FB] p-4 text-sm text-[#12133D]">
          {e.participants.length ? `${e.participants.length} of ${e.participant_count} names given. ` : "No names given yet. "}
          Confirming adds {namesToFollow} &ldquo;Name to follow&rdquo; trainee{namesToFollow === 1 ? "" : "s"} to the class, billed on the same invoice. Rename them when the names arrive.
        </div>
      )}
      {e.status === "Confirmed" && (e.places_to_name ?? 0) > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {e.places_to_name} place{e.places_to_name === 1 ? " is" : "s are"} on the class as &ldquo;Name to follow&rdquo;. When {e.institution ?? e.contact_name} sends the names, open those trainees from the{" "}
          {e.training_batch && <Link href={`/batches/${encodeURIComponent(e.training_batch)}`} className="font-semibold underline">class</Link>} and enter each person&apos;s name. Certificates can&apos;t be requested until they&apos;re named.
        </div>
      )}
      {e.status === "Confirmed" && e.sales_invoice && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          Confirmed. Draft invoice{" "}
          <Link href={`/invoices/${encodeURIComponent(e.sales_invoice)}`} className="font-semibold underline">{e.sales_invoice}</Link>{" "}
          is ready: submit it, then email it from the invoice so they get the M-Pesa pay link.
        </div>
      )}

      <DetailList
        rows={[
          { label: "Enrolling as", value: e.enrolment_type },
          { label: "Contact", value: e.contact_name },
          { label: "Email", value: e.email ? <a href={`mailto:${e.email}`} className="text-[#2E3094] hover:underline">{e.email}</a> : null },
          { label: "Phone", value: e.phone ? <a href={`tel:${e.phone.replace(/\s/g, "")}`} className="text-[#2E3094] hover:underline">{e.phone}</a> : null },
          { label: "Class", value: e.training_batch ? <RecordLink href={`/batches/${encodeURIComponent(e.training_batch)}`} sub={e.training_batch}>{e.course_name ?? e.course}</RecordLink> : null },
          { label: "Dates", value: e.class ? `${formatDate(e.class.start_date)}${e.class.end_date && e.class.end_date !== e.class.start_date ? ` to ${formatDate(e.class.end_date)}` : ""}` : null },
          { label: "Places left", value: e.places_left === null ? "No limit" : e.places_left },
          { label: "Places", value: e.participant_count },
          { label: "Names given", value: `${e.participants.length} of ${e.participant_count}` },
          { label: "Fee per person", value: formatKes(e.fee_per_person) },
          { label: "Total", value: formatKes(e.total_fee) },
          ...(e.customer ? [{ label: "Billed to", value: <RecordLink href={`/customers/${encodeURIComponent(e.customer)}`}>{e.customer}</RecordLink> }] : []),
          ...(e.decided_by ? [{ label: e.status === "Declined" ? "Declined by" : "Confirmed by", value: `${e.decided_by}${e.decided_on ? `, ${formatDate(e.decided_on.slice(0, 10))}` : ""}` }] : []),
          ...(e.decline_reason ? [{ label: "Reason given", value: e.decline_reason }] : []),
        ]}
      />

      {e.message && (
        <section>
          <h2 className="mb-1 text-base">Their message</h2>
          <p className="whitespace-pre-line rounded-2xl border border-[#E3E5F1] bg-white p-5 text-sm">{e.message}</p>
        </section>
      )}

      <section>
        <h2 className="mb-1 text-base">Participants</h2>
        <RecordTable
          columns={[
            { header: "Name", cell: (row) => (row.trainee ? <RecordLink href={`/trainees/${encodeURIComponent(row.trainee)}`} sub={row.trainee}>{row.full_name}</RecordLink> : row.full_name) },
            { header: "Profession", cell: (row) => row.profession ?? "—" },
            { header: "Email", cell: (row) => row.email ?? "—", wide: true },
            { header: "Phone", cell: (row) => row.phone ?? "—", wide: true },
            { header: "ID / passport", cell: (row) => row.id_number ?? "—", wide: true },
            { header: "Registration no.", cell: (row) => row.registration_number ?? "—", wide: true },
          ]}
          rows={e.participants}
          rowKey={(row) => row.name}
          empty="No names yet: they can follow later"
        />
      </section>
      <RecordHistory doctype="Class Enrolment" name={name} />
    </div>
  )
}
