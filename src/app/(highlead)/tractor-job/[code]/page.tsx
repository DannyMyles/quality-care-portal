import type { Metadata } from "next"
import { cache } from "react"
import { AlertTriangle } from "@/components/icons"
import { getTractorFormInfo } from "@/lib/frappe/client"
import { TractorJobForm } from "./job-form"

// One fetch for both the page and its title.
const formInfo = cache(getTractorFormInfo)

/** Public: tractor operators open this from the link they were sent, and send in each day's report. */
export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const info = await formInfo((await params).code)
  return { title: info.title || undefined, robots: { index: false, follow: false } }
}

export default async function TractorJobPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const info = await formInfo(code)
  const reach = [info.contact.phones, info.contact.email].filter(Boolean).join(" | ")
  const contact = reach ? <p className="text-xs text-[#6A6C8C]">Questions? {reach}</p> : null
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
        {info.company && <p className="text-sm text-[#6A6C8C]">{info.company}</p>}
        <h2 className="text-[26px] leading-tight font-bold text-[#12133D]">{info.title}</h2>
        {info.intro && <p className="mt-1 text-sm whitespace-pre-line text-[#6A6C8C]">{info.intro}</p>}
      </div>
      {info.open ? (
        <TractorJobForm code={code} natures={info.natures ?? []} operators={info.operators ?? []} currency={info.currency ?? ""} today={info.today ?? new Date().toISOString().slice(0, 10)} />
      ) : (
        <p role="status" className="rounded-xl bg-[#F5C400]/20 px-3 py-3 text-sm text-[#755A00]">This form isn&apos;t taking reports at the moment. Please call the office.</p>
      )}
      {contact}
    </div>
  )
}
