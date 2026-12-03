"use client"

import { useEffect, useState, useTransition } from "react"
import { CheckCircle2 } from "@/components/icons"
import { LoadingButton } from "@/components/shared/loading-button"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { submitTractorJob } from "@/lib/actions"

const UNITS: Record<string, string> = { Acres: "How many acres?", Hours: "How many hours?", Trips: "How many trips?", Days: "How many days?", "Fixed Price": "How many jobs?" }
const NAME_KEY = "tractor-job-operator"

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

export function TractorJobForm({ code, bases, payments, today }: { code: string; bases: string[]; payments: string[]; today: string }) {
  const blank = { hire_date: today, customer_name: "", customer_phone: "", location: "", charge_basis: "Acres", quantity: "", amount_charged: "", payment: "Not paid yet", mpesa_code: "", notes: "" }
  const [operator, setOperator] = useState<{ name?: string; phone?: string }>({})
  const [job, setJob] = useState(blank)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<string | null>(null)
  const [pending, start] = useTransition()
  // The operator's name and phone from their last job, so they needn't type them each time.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage is only readable after the first render
  useEffect(() => setOperator((current) => (current.name ? current : remembered())), [])
  const set = (field: keyof typeof blank) => (value: string) => {
    setJob((current) => ({ ...current, [field]: value }))
    setError(null)
  }

  if (sent) {
    return (
      <div role="status" className="flex flex-col items-center gap-3 rounded-xl bg-[#0AC6A2]/15 px-4 py-6 text-center text-[#056D59]">
        <CheckCircle2 className="size-8" />
        <p className="font-semibold">Job sent. Thank you</p>
        <p className="text-sm">The office will check it and book it. Your reference is <strong>{sent}</strong>.</p>
        <Button variant="outline" onClick={() => { setJob(blank); setSent(null) }}>Send another job</Button>
      </div>
    )
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!operator.name?.trim()) return setError("Enter your name.")
    if (!job.customer_name.trim()) return setError("Enter the customer's name.")
    if (!(Number(job.quantity) > 0)) return setError(UNITS[job.charge_basis] ?? "Enter how much work was done.")
    if (!(Number(job.amount_charged) > 0)) return setError("Enter the amount charged.")
    setError(null)
    start(async () => {
      const result = await submitTractorJob(code, { ...job, operator_name: operator.name ?? "", operator_phone: operator.phone ?? "" })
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
        <Field id="operator_name" label="Your name" required>
          <Input id="operator_name" value={operator.name ?? ""} autoComplete="name" onChange={(event) => setOperator((current) => ({ ...current, name: event.target.value }))} />
        </Field>
        <Field id="operator_phone" label="Your phone">
          <Input id="operator_phone" type="tel" value={operator.phone ?? ""} autoComplete="tel" onChange={(event) => setOperator((current) => ({ ...current, phone: event.target.value }))} />
        </Field>
      </div>
      <Field id="hire_date" label="Date of the job" required>
        <Input id="hire_date" type="date" value={job.hire_date} max={today} required onChange={(event) => set("hire_date")(event.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="customer_name" label="Customer's name" required>
          <Input id="customer_name" value={job.customer_name} onChange={(event) => set("customer_name")(event.target.value)} />
        </Field>
        <Field id="customer_phone" label="Customer's phone">
          <Input id="customer_phone" type="tel" value={job.customer_phone} onChange={(event) => set("customer_phone")(event.target.value)} />
        </Field>
      </div>
      <Field id="location" label="Where was the job?">
        <Input id="location" value={job.location} placeholder="Village, farm or area" onChange={(event) => set("location")(event.target.value)} />
      </Field>
      <Choice name="charge_basis" label="Charged by" options={bases} value={job.charge_basis} onChange={set("charge_basis")} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="quantity" label={UNITS[job.charge_basis] ?? "How much?"} required>
          <Input id="quantity" type="number" inputMode="decimal" min="0" step="any" value={job.quantity} onChange={(event) => set("quantity")(event.target.value)} />
        </Field>
        <Field id="amount_charged" label="Total charged (KES)" required>
          <Input id="amount_charged" type="number" inputMode="decimal" min="0" step="any" value={job.amount_charged} onChange={(event) => set("amount_charged")(event.target.value)} />
        </Field>
      </div>
      <Choice name="payment" label="Paid how" options={payments} value={job.payment} onChange={set("payment")} />
      {job.payment === "M-Pesa" && (
        <Field id="mpesa_code" label="M-Pesa code" hint="From the customer's M-Pesa message, such as SLK4H7Q2P9.">
          <Input id="mpesa_code" value={job.mpesa_code} autoCapitalize="characters" onChange={(event) => set("mpesa_code")(event.target.value)} />
        </Field>
      )}
      <Field id="notes" label="Anything else?" hint="Fuel bought, a breakdown, part payment and so on.">
        <Textarea id="notes" value={job.notes} maxLength={1000} onChange={(event) => set("notes")(event.target.value)} />
      </Field>
      {error && <p role="alert" className="rounded-lg bg-[#EB2239]/10 px-3 py-2 text-sm text-[#87000A]">{error}</p>}
      <LoadingButton type="submit" loading={pending} loadingText="Sending" className="h-11">Send job</LoadingButton>
    </form>
  )
}
