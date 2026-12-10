"use client"

import { useEffect, useState, useTransition } from "react"
import { CheckCircle2 } from "@/components/icons"
import { LoadingButton } from "@/components/shared/loading-button"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { submitTractorJob } from "@/lib/actions"

const NAME_KEY = "tractor-job-operator"
const SOMEONE_ELSE = "__someone_else__"
const selectClass = "h-10 w-full min-w-0 rounded-xl border border-[#DADCEB] bg-white px-3 text-base shadow-xs outline-none hover:border-[#B9BCD6] focus-visible:border-[#2E3094] focus-visible:ring-4 focus-visible:ring-[#2E3094]/15 md:text-sm"

export interface Operator {
  name: string
  phone: string
}

/** A choice of "Nature of work", as set by the office: what one of its charge is called, and whether it is billable work. */
export interface Nature {
  name: string
  unit: string
  worked: boolean
}

function remembered() {
  try {
    return JSON.parse(localStorage.getItem(NAME_KEY) ?? "{}") as { name?: string; phone?: string }
  } catch {
    return {}
  }
}

/** One choice from a few: big buttons, easy to tap on a phone, and a radio group underneath. */
function Choice({ name, label, options, value, onChange }: { name: string; label: string; options: string[]; value: string; onChange: (value: string) => void }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium text-[#12133D]">{label}<span aria-hidden className="text-[#B5152A]"> *</span></legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label key={option} className={`flex h-10 cursor-pointer items-center rounded-lg border px-3.5 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#2E3094] ${value === option ? "border-[#2E3094] bg-[#2E3094] text-white" : "border-[#E3E5F1] bg-white"}`}>
            <input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} className="sr-only" />
            {option}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Field({ id, label, required, hint, children }: { id: string; label: string; required?: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}{required && <span aria-hidden className="text-[#B5152A]"> *</span>}</Label>
      {children}
      {hint && <p className="text-xs text-[#6A6C8C]">{hint}</p>}
    </div>
  )
}

function Money({ id, label, required, hint, value, onChange }: { id: string; label: string; required?: boolean; hint?: string; value: string; onChange: (value: string) => void }) {
  return (
    <Field id={id} label={label} required={required} hint={hint}>
      <Input id={id} type="number" inputMode="decimal" min="0" step="any" value={value} onChange={(event) => onChange(event.target.value)} />
    </Field>
  )
}

const answered = (value: string) => value.trim() !== "" && Number(value) >= 0

/** The office's daily report, as its Google Form asked it: the day's work, fuel and any extra cost. */
export function TractorJobForm({ code, natures, operators, currency, today }: { code: string; natures: Nature[]; operators: Operator[]; currency: string; today: string }) {
  const blank = { hire_date: today, nature_of_work: "", rate: "", amount_charged: "", customer_name: "", customer_phone: "", fuel_litres: "", fuel_cost: "", extra_cost: "", extra_cost_for: "" }
  const [operator, setOperator] = useState<{ name?: string; phone?: string }>({})
  // Someone not on the office's list types their name instead of picking it.
  const [typing, setTyping] = useState(false)
  const [job, setJob] = useState(blank)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<string | null>(null)
  const [pending, start] = useTransition()
  // The operator's name and phone from their last report, so they needn't type them each time.
  // Browser storage is only readable after the first render.
  useEffect(() => {
    const last = remembered()
    if (!last.name) return
    const known = operators.find((row) => row.name === last.name)
    /* eslint-disable react-hooks/set-state-in-effect -- browser storage is only readable after the first render */
    setOperator((current) => (current.name ? current : { name: last.name, phone: known?.phone || last.phone }))
    if (!known) setTyping(true)
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [operators])
  const pick = (value: string) => {
    setError(null)
    if (value === SOMEONE_ELSE) {
      setTyping(true)
      setOperator({})
      return
    }
    setTyping(false)
    setOperator({ name: value, phone: operators.find((row) => row.name === value)?.phone ?? "" })
  }
  const set = (field: keyof typeof blank) => (value: string) => {
    setJob((current) => ({ ...current, [field]: value }))
    setError(null)
  }
  const nature = natures.find((row) => row.name === job.nature_of_work)
  const worked = Boolean(nature?.worked)
  const unit = nature?.unit ?? ""
  const money = (label: string) => (currency ? `${label} (${currency})` : label)
  const units = worked && Number(job.rate) > 0 && Number(job.amount_charged) > 0 ? Math.round((Number(job.amount_charged) / Number(job.rate)) * 100) / 100 : null

  if (sent) {
    return (
      <div role="status" className="flex flex-col items-center gap-3 rounded-xl bg-[#0AC6A2]/15 px-4 py-6 text-center text-[#056D59]">
        <CheckCircle2 className="size-8" />
        <p className="font-semibold">Report sent. Thank you</p>
        <p className="text-sm">The office will check it. Your reference is <strong>{sent}</strong>.</p>
        <Button variant="outline" onClick={() => { setJob(blank); setSent(null) }}>Send another report</Button>
      </div>
    )
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (pending) return
    if (!operator.name?.trim()) return setError("Enter your name.")
    if (!job.hire_date) return setError("Enter the date.")
    if (!job.nature_of_work) return setError("Choose the nature of work.")
    if (worked && !(Number(job.rate) > 0)) return setError(`Enter the cost per ${unit}.`)
    if (worked && !(Number(job.amount_charged) > 0)) return setError(`Enter the total cost for ${job.nature_of_work.toLowerCase()}.`)
    if (!answered(job.fuel_cost)) return setError("Enter the total fuel cost. Put 0 if there was none.")
    if (!answered(job.extra_cost)) return setError("Enter any extra cost for service/damage. Put 0 if there was none.")
    if (Number(job.extra_cost) > 0 && !job.extra_cost_for.trim()) return setError("Say what the extra cost is for.")
    setError(null)
    const work = worked ? {} : { rate: "", amount_charged: "", customer_name: "", customer_phone: "" }
    start(async () => {
      const result = await submitTractorJob(code, { ...job, ...work, operator_name: operator.name ?? "", operator_phone: operator.phone ?? "" })
      if (!result.ok) return setError(result.error)
      try {
        localStorage.setItem(NAME_KEY, JSON.stringify(operator))
      } catch {
        // Remembering the name is only a convenience.
      }
      setSent(result.data.reference)
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Field id="operator_name" label="Your name" required hint={typing || operator.name ? undefined : "Not on the list? Choose “Someone else”."}>
            <select id="operator_name" className={selectClass} value={typing ? SOMEONE_ELSE : (operator.name ?? "")} onChange={(event) => pick(event.target.value)}>
              <option value="" disabled>Choose your name</option>
              {operators.map((row) => <option key={row.name} value={row.name}>{row.name}</option>)}
              <option value={SOMEONE_ELSE}>Someone else</option>
            </select>
          </Field>
          {typing && <Input id="operator_new_name" aria-label="Type your name" placeholder="Type your name" value={operator.name ?? ""} autoComplete="name" autoFocus onChange={(event) => setOperator((current) => ({ ...current, name: event.target.value }))} />}
        </div>
        <Field id="operator_phone" label="Your phone">
          <Input id="operator_phone" type="tel" value={operator.phone ?? ""} autoComplete="tel" onChange={(event) => setOperator((current) => ({ ...current, phone: event.target.value }))} />
        </Field>
      </div>
      <Field id="hire_date" label="Date" required>
        <Input id="hire_date" type="date" value={job.hire_date} max={today} required onChange={(event) => set("hire_date")(event.target.value)} />
      </Field>
      <Choice name="nature_of_work" label="Nature of work" options={natures.map((row) => row.name)} value={job.nature_of_work} onChange={set("nature_of_work")} />
      {worked && (
        <>
          <Money id="rate" label={money(`Cost per ${unit}?`)} required value={job.rate} onChange={set("rate")} />
          <Money id="amount_charged" label={money(`Total cost for ${job.nature_of_work.toLowerCase()}`)} required value={job.amount_charged} onChange={set("amount_charged")} hint={units !== null ? `That is ${units} ${unit}${units === 1 ? "" : "s"}.` : undefined} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="customer_name" label="Customer's name" hint="Who the work was for, if you know.">
              <Input id="customer_name" value={job.customer_name} onChange={(event) => set("customer_name")(event.target.value)} />
            </Field>
            <Field id="customer_phone" label="Customer's phone">
              <Input id="customer_phone" type="tel" value={job.customer_phone} onChange={(event) => set("customer_phone")(event.target.value)} />
            </Field>
          </div>
        </>
      )}
      <Money id="fuel_litres" label="How many litres refilled?" value={job.fuel_litres} onChange={set("fuel_litres")} />
      <Money id="fuel_cost" label={money("Total fuel cost?")} required hint="Put 0 if no fuel was bought." value={job.fuel_cost} onChange={set("fuel_cost")} />
      <Money id="extra_cost" label={money("Any extra cost for service/damage?")} required hint="Put 0 if there was none." value={job.extra_cost} onChange={set("extra_cost")} />
      <Field id="extra_cost_for" label="What is the extra cost for?" required={Number(job.extra_cost) > 0}>
        <Textarea id="extra_cost_for" value={job.extra_cost_for} maxLength={1000} onChange={(event) => set("extra_cost_for")(event.target.value)} />
      </Field>
      {error && <p role="alert" className="rounded-lg bg-[#EB2239]/10 px-3 py-2 text-sm text-[#87000A]">{error}</p>}
      <LoadingButton type="submit" loading={pending} loadingText="Sending" className="h-11">Send report</LoadingButton>
    </form>
  )
}
