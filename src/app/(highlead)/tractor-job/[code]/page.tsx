import type { Metadata } from "next"
import { AlertTriangle } from "@/components/icons"
import { getTractorFormInfo } from "@/lib/frappe/client"
import { TractorJobForm } from "./job-form"

export const metadata: Metadata = { title: "Tractor daily report", robots: { index: false, follow: false } }

/** Public: tractor operators open this from the link they were sent, and send in each day's report. */
export default async function TractorJobPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const info = await getTractorFormInfo(code)
  const contact = <p className="text-xs text-[#6A6C8C]">Questions? {info.contact.phones} | {info.contact.email}</p>
  if (!info.found) {
    return (
      <div role="status" className="flex flex-col gap-3">
        <span className="flex size-12 items-center justify-center rounded-full bg-[#EB2239]/10 text-[#B5152A]"><AlertTriangle className="size-6" /></span>
        <h2 className="text-2xl font-bold text-[#12133D]">This form link isn&apos;t valid</h2>
        <p className="text-sm text-[#6A6C8C]">It may be incomplete or replaced by a new one. Please ask the office for the link again.</p>
        {contact}
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-sm text-[#6A6C8C]">Tractor hire</p>
        <h2 className="text-[26px] leading-tight font-bold text-[#12133D]">Tractor daily report</h2>
        <p className="mt-1 text-sm text-[#6A6C8C]">This form <strong>must</strong> be filled in daily, to keep tractor operations on track. The office checks each report.</p>
      </div>
      {info.open ? (
        <TractorJobForm code={code} natures={info.natures ?? []} today={info.today ?? new Date().toISOString().slice(0, 10)} />
      ) : (
        <p role="status" className="rounded-xl bg-[#F5C400]/20 px-3 py-3 text-sm text-[#755A00]">This form isn&apos;t taking reports at the moment. Please call the office.</p>
      )}
      {contact}
    </div>
  )
}
