"use server"

import { cookies, headers } from "next/headers"
import { NO_WORK } from "@/lib/tractor"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { cookieOptions, openSession, sealSession, SESSION_COOKIE, toSession, type TokenResponse } from "@/lib/auth/session"
import { api, COMPANY_COOKIE, errorMessage, FrappeError } from "@/lib/frappe/client"
import { API_BASE, FRAPPE_PUBLIC_URL, siteHeaders } from "@/lib/frappe/config"

export type ActionResult<T = unknown> = { ok: true; data: T } | { ok: false; error: string }
export type FormValues = Record<string, string | number | boolean | null | undefined>

export interface SearchHit {
  group: string
  title: string
  detail: string
  name: string
  path: string
}

/** Sign-in and reset calls come from this server, so tell Frappe's rate limits who is really asking. */
async function guestCall(endpoint: string, body: Record<string, unknown>) {
  const forwarded = (await headers()).get("x-forwarded-for")
  const response = await fetch(`${API_BASE}.${endpoint}`, {
    method: "POST",
    cache: "no-store",
    headers: { ...siteHeaders, "Content-Type": "application/json", ...(forwarded ? { "X-Forwarded-For": forwarded } : {}) },
    body: JSON.stringify(body),
  })
  return { response, json: (await response.json().catch(() => ({}))) as Record<string, unknown> }
}

async function run<T>(endpoint: string, body: Record<string, unknown>): Promise<ActionResult<T>> {
  try {
    const data = await api<T>(endpoint, { body })
    revalidatePath("/", "layout")
    return { ok: true, data }
  } catch (error) {
    if (error instanceof FrappeError) return { ok: false, error: error.message }
    throw error // Includes Next's redirects, which must carry on.
  }
}

/** Blank optional fields should reach Frappe as missing, not as empty text. */
function clean(values: FormValues) {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== "" && value !== undefined))
}

export async function signIn(_: string | null, form: FormData): Promise<string | null> {
  const usr = String(form.get("email") ?? "").trim()
  const pwd = String(form.get("password") ?? "")
  const next = String(form.get("next") ?? "")
  if (!usr || !pwd) return "Enter your email and password."
  let tokens: TokenResponse | undefined
  try {
    const { response, json } = await guestCall("login", { usr, pwd })
    if (response.status === 401) return "Incorrect email or password."
    if (!response.ok) return errorMessage(json, response.status)
    tokens = json.tokens as TokenResponse
  } catch {
    return "The system can't be reached right now. Please try again shortly."
  }
  ;(await cookies()).set(SESSION_COOKIE, await sealSession(toSession(tokens)), cookieOptions())
  // Only ever return to a page on this site.
  const page = next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard"
  redirect((await throughDesk(tokens.access_token, page)) ?? page)
}

/**
 * Signing in opens Desk too. The browser has to visit Frappe once for its Desk cookie, so it passes
 * through there and straight back here. If that can't be arranged, the portal still works and the
 * Open Full System button still signs them in.
 */
async function throughDesk(token: string, page: string) {
  try {
    const request = await headers()
    const host = request.get("x-forwarded-host") ?? request.get("host")
    const scheme = request.get("x-forwarded-proto") ?? (process.env.NODE_ENV === "production" && process.env.SESSION_COOKIE_SECURE !== "false" ? "https" : "http")
    const response = await fetch(`${API_BASE}.desk_link`, {
      method: "POST",
      cache: "no-store",
      headers: { ...siteHeaders, "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ return_to: `${scheme}://${host}${page}` }),
    })
    if (!response.ok) return null
    const { message } = (await response.json()) as { message: { key: string } }
    const target = new URL(`${FRAPPE_PUBLIC_URL}/api/method/quality_care.api.v1.open_desk`)
    target.searchParams.set("key", message.key)
    return target.toString()
  } catch {
    return null
  }
}

export async function signOut() {
  const store = await cookies()
  const session = await openSession(store.get(SESSION_COOKIE)?.value)
  if (session) {
    await fetch(`${API_BASE}.logout`, {
      method: "POST",
      headers: { ...siteHeaders, Authorization: `Bearer ${session.accessToken}` },
    }).catch(() => null)
  }
  store.delete(SESSION_COOKIE)
  redirect("/login")
}

export async function forgotPassword(_: { sent?: boolean; error?: string } | null, form: FormData) {
  const email = String(form.get("email") ?? "").trim()
  if (!email) return { error: "Enter your email address." }
  try {
    const { response } = await guestCall("forgot_password", { email })
    if (response.status === 429) return { error: "Too many requests. Please try again later." }
    if (!response.ok) return { error: "The system can't be reached right now. Please try again shortly." }
    return { sent: true }
  } catch {
    return { error: "The system can't be reached right now. Please try again shortly." }
  }
}

export async function resetPassword(key: string, newPassword: string): Promise<ActionResult> {
  try {
    const { response, json } = await guestCall("reset_password", { key, new_password: newPassword })
    if (response.status === 429) return { ok: false, error: "Too many attempts. Please try again later." }
    if (!response.ok) return { ok: false, error: errorMessage(json, response.status) }
    return { ok: true, data: null }
  } catch {
    return { ok: false, error: "The system can't be reached right now. Please try again shortly." }
  }
}

export const changePassword = async (oldPassword: string, newPassword: string) =>
  run("change_password", { old_password: oldPassword, new_password: newPassword })

export async function signOutEverywhere(): Promise<ActionResult> {
  const result = await run("sign_out_everywhere", {})
  if (!result.ok) return result
  ;(await cookies()).delete(SESSION_COOKIE)
  redirect("/login")
}

/** Results, or null when the search itself failed (so the box can say so instead of "Nothing found"). */
export async function searchRecords(query: string): Promise<SearchHit[] | null> {
  return api<SearchHit[]>("search", { params: { query } }).catch(() => null)
}

export type PayStatus = { status: "Sent" | "Paid" | "Failed" | "Unknown"; receipt?: string; balance?: number }

export async function payRequest(code: string, phone: string, amount: number): Promise<ActionResult<{ reference: string }>> {
  try {
    const { response, json } = await guestCall("pay_request", { code, phone, amount })
    if (response.status === 429) return { ok: false, error: "Too many attempts. Please try again later, or pay by Paybill." }
    if (!response.ok) return { ok: false, error: errorMessage(json, response.status) }
    return { ok: true, data: json.message as { reference: string } }
  } catch {
    return { ok: false, error: "We couldn't reach the payment system. Please try again shortly." }
  }
}

export async function payStatus(code: string, reference: string): Promise<PayStatus> {
  try {
    const url = new URL(`${API_BASE}.pay_status`)
    url.searchParams.set("code", code)
    url.searchParams.set("reference", reference)
    const response = await fetch(url, { cache: "no-store", headers: siteHeaders })
    return response.ok ? (((await response.json()) as { message: PayStatus }).message) : { status: "Unknown" }
  } catch {
    return { status: "Unknown" }
  }
}

export interface ImportPreview {
  token: string
  total: number
  ready: number
  problems: { row: number; name: string; type: "error" | "duplicate"; message: string }[]
  /** Rows that will be saved, with something worth knowing about them. */
  notes: { row: number; name: string; message: string }[]
  /** How many go onto the class, when importing into one. */
  to_class: number
  batch: string | null
}

export interface ImportResult {
  created: number
  failed: { row: number; name: string; message: string }[]
  added?: number
  batch?: string | null
}

export async function previewImport(form: FormData): Promise<ActionResult<ImportPreview>> {
  const file = form.get("file")
  if (!(file instanceof File) || !file.size) return { ok: false, error: "Choose a file first." }
  const content = Buffer.from(await file.arrayBuffer()).toString("base64")
  const batch = form.get("batch") || undefined
  const customer = form.get("customer") || undefined
  return run<ImportPreview>("import_preview", { kind: form.get("kind"), filename: file.name, content, batch, customer })
}

export const commitImport = async (kind: string, token: string) => run<ImportResult>("import_commit", { kind, token })
export const sendInvite = async (user: string) => run("send_invite", { user })

export async function lookup(kind: string, search: string) {
  return api<{ name: string; label?: string; outstanding_amount?: number; standard_rate?: number }[]>("lookup", {
    params: { kind, search },
  }).catch(() => [])
}

export const saveTrainee = async (values: FormValues) => run<string>("save_trainee", { data: clean(values) })
export const createTraineeCustomer = async (name: string) => run<string>("create_trainee_customer", { name })
export const saveBatch = async (values: FormValues) => run<string>("save_batch", { data: clean(values) })
export const confirmEnrolment = async (name: string) => run<{ invoice: string | null; added: number; already_on_class: number }>("confirm_enrolment", { name })
export const declineEnrolment = async (name: string, values: FormValues) => run<string>("decline_enrolment", { name, reason: values.reason })
export const addBatchTrainee = async (batch: string, values: FormValues) => run("add_batch_trainee", { batch, ...clean(values) })
export const setTraineeCompleted = async (batch: string, row: string, completed: boolean) =>
  run("update_batch_trainee", { batch, row, completed: completed ? 1 : 0 })
export const removeBatchTrainee = async (batch: string, row: string) => run("remove_batch_trainee", { batch, row })
export const createBatchInvoices = async (name: string) => run<string[]>("create_batch_invoices", { name })
export const requestBatchCertificates = async (name: string) => run<string[]>("request_batch_certificates", { name })
export const certificateAction = async (name: string, action: string) => run("certificate_action", { name, action })
export const saveTractorLog = async (values: FormValues) => run<string>("save_tractor_log", { data: clean(values) })
export const createTractorInvoice = async (name: string) => run<string>("create_tractor_invoice", { name })
export const createCustomer = async (values: FormValues) => run<string>("create_customer", clean(values))
export const createSupplier = async (values: FormValues) => run<string>("create_supplier", clean(values))
// Not cleaned: a blank PIN here means clear it.
export const updateSupplier = async (name: string, values: FormValues) => run<string>("update_supplier", { name, ...values })
export const createEquipment = async (values: FormValues) => run<string>("create_equipment", clean(values))
export const createTeamMember = async (values: FormValues) => run<{ name: string; invited: boolean }>("create_team_member", clean(values))
export const setItemPrice = async (name: string, values: FormValues) => run<number>("set_item_price", { name, ...values })
export const updateTractorLog = async (name: string, values: FormValues) => run<string>("save_tractor_log", { data: { name, ...values } })
export const updateTeamMember = async (user: string, values: FormValues) => run<string>("update_team_member", { user, ...values })
export const submitInvoice = async (name: string) => run("submit_invoice", { name })
export const recordPayment = async (invoice: string, values: FormValues) => run("record_payment", { invoice, ...clean(values) })
export const requestMpesa = async (invoice: string, values: FormValues) => run("request_mpesa", { invoice, ...clean(values) })
export const retryEtims = async (invoice: string) => run("retry_etims", { invoice })
export const allocateMpesa = async (payment: string, values: FormValues) => run("allocate_mpesa", { payment, ...clean(values) })
export const createBill = async (values: FormValues) => run<{ name: string }>("create_bill", clean(values))
export const submitBill = async (name: string) => run("submit_bill", { name })
export const payBill = async (bill: string, values: FormValues) => run("pay_bill", { bill, ...clean(values) })

/** Work in another company. Frappe only honours companies this person may use. */
export async function switchCompany(name: string) {
  ;(await cookies()).set(COMPANY_COOKIE, name, { httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production" && process.env.SESSION_COOKIE_SECURE !== "false", maxAge: 60 * 60 * 24 * 365 })
  revalidatePath("/", "layout")
}

// Email
export interface EmailDraft {
  ready: boolean
  problem: string | null
  sender: string | null
  to: string
  subject: string
  message: string
  attachment: string
}

export async function emailDraft(kind: string, name: string): Promise<ActionResult<EmailDraft>> {
  try {
    return { ok: true, data: await api<EmailDraft>("email_draft", { params: { kind, name } }) }
  } catch (error) {
    if (error instanceof FrappeError) return { ok: false, error: error.message }
    throw error
  }
}

export const sendEmail = async (kind: string, name: string, values: FormValues) => run("send_email", { kind, name, ...clean(values) })
export const replyEmail = async (name: string, values: FormValues) => run("reply_email", { name, ...clean(values) })
export const closeEmail = async (name: string, closed: boolean) => run("close_email", { name, closed: closed ? 1 : 0 })
export const unfileEmail = async (name: string) => run("file_email", { name })

/** Which pick-list holds each kind of record an email can be filed under. */
const FILE_UNDER: Record<string, string> = { Customer: "customer", Supplier: "supplier", "Sales Invoice": "any_invoice", "Purchase Invoice": "bill", Trainee: "trainee" }

export async function fileEmail(name: string, values: FormValues) {
  const doctype = String(values.doctype ?? "")
  return run("file_email", { name, doctype, docname: values[FILE_UNDER[doctype]] })
}

// Equipment hire
export interface HireLine {
  asset: string
  condition_out: string
  rate?: number
}

export const saveHire = async (data: Record<string, unknown>) => run<string>("save_hire", { data })
export const returnHire = async (name: string, returnDate: string, conditions: Record<string, string>, notes?: string, charges?: Record<string, number>) =>
  run<string>("return_hire", { name, return_date: returnDate, conditions: JSON.stringify(conditions), notes: notes || undefined, charges: JSON.stringify(charges ?? {}) })
export const takeDeposit = async (name: string, values: FormValues) => run<string>("take_hire_deposit", { name, ...clean(values) })
export const createDamageInvoice = async (name: string) => run<string>("create_damage_invoice", { name })
export const settleDeposit = async (name: string, values: FormValues) => run<string>("settle_hire_deposit", { name, ...clean(values) })
export const approveHireRate = async (name: string) => run<string>("approve_hire_rate", { name })
export const createHireInvoice = async (name: string) => run<string>("create_hire_invoice", { name })
export const setHireRates = async (item: string, values: FormValues) => run("set_hire_rates", { item, day: values.day || 0, week: values.week || 0 })
export const updateHireNotes = async (name: string, values: FormValues) => run<string>("save_hire", { data: { name, notes: values.notes ?? "" } })

export async function hireEquipment(search: string) {
  return api<{ name: string; label: string; item_code: string; day: number; week: number }[]>("lookup", { params: { kind: "hire_equipment", search } }).catch(() => [])
}

// Class feedback
export const setFeedbackOpen = async (batch: string, open: boolean) => run("set_feedback_open", { batch, open: open ? 1 : 0 })

export async function submitFeedback(code: string, answers: Record<string, string | number | null>): Promise<ActionResult> {
  try {
    const { response, json } = await guestCall("submit_feedback", { code, ...answers })
    if (response.status === 429) return { ok: false, error: "Too many attempts from this connection. Please try again later." }
    if (!response.ok) return { ok: false, error: errorMessage(json, response.status) }
    return { ok: true, data: null }
  } catch {
    return { ok: false, error: "We couldn't send your feedback. Please try again shortly." }
  }
}
// The tractor job form
export async function submitTractorJob(code: string, job: Record<string, string>): Promise<ActionResult<{ reference: string }>> {
  try {
    const { response, json } = await guestCall("submit_tractor_job", { code, ...job })
    if (response.status === 429) return { ok: false, error: "Too many jobs sent from this connection. Please try again later or call the office." }
    if (!response.ok) return { ok: false, error: errorMessage(json, response.status) }
    return { ok: true, data: (json.message as { reference: string }) }
  } catch {
    return { ok: false, error: "We couldn't send the job. Check your connection and try again." }
  }
}
export const setTractorFormOpen = async (open: boolean) => run("set_tractor_form_open", { open: open ? 1 : 0 })
export const newTractorFormLink = async () => run("new_tractor_form_link", {})
export const addTractorOperator = async (values: FormValues) => run("add_tractor_operator", { name: values.name ?? "", phone: values.phone ?? "" })
export const removeTractorOperator = async (id: string) => run("remove_tractor_operator", { id })
export const saveTractorWorkType = async (id: string | null, values: FormValues) => run("save_tractor_work_type", { name: values.name ?? "", charge_basis: values.charge_basis === NO_WORK ? "" : (values.charge_basis ?? ""), item: values.item ?? "", ...(id ? { id } : {}) })
export const removeTractorWorkType = async (id: string) => run("remove_tractor_work_type", { id })
export const saveTractorFormText = async (values: FormValues) => run("save_tractor_form_text", { title: values.title ?? "", intro: values.intro ?? "" })
export const approveTractorJob = async (name: string, values: FormValues) => run<string>("approve_tractor_job", { name, ...clean(values) })
export const rejectTractorJob = async (name: string, values: FormValues) => run<string>("reject_tractor_job", { name, reason: values.reason ?? "" })
export const deleteHire = async (name: string) => run<string>("delete_hire", { name })
export const saveFeedback = async (values: FormValues) => run<string>("save_feedback", { data: values })
export const deleteFeedback = async (name: string) => run<string>("delete_feedback", { name })
export const saveReminderSettings = async (data: Record<string, string | number>) => run("save_reminder_settings", { data })
export const requestFeedback = async (batch: string) => run<{ sent: number; no_email: number; answered: number; already: number }>("request_feedback", { batch })
export const addClassTrainer = async (batch: string, values: FormValues) => run("add_class_trainer", { batch, ...clean(values) })
export const updateClassTrainer = async (batch: string, row: string, values: FormValues) => run("update_class_trainer", { batch, row, ...clean(values) })
export const removeClassTrainer = async (batch: string, row: string) => run("remove_class_trainer", { batch, row })
export const createTrainerBills = async (batch: string) => run<string[]>("create_trainer_bills", { batch })
export const saveRecurringCharge = async (values: FormValues) => run<string>("save_recurring_charge", { data: values })
export const createRecurringInvoices = async (name?: string) => run<string[]>("create_recurring_invoices", name ? { name } : {})

/** A draft supplier bill from an emailed invoice. Returns the bill's name, to open it. */
export async function billFromEmail(name: string, values: FormValues): Promise<ActionResult<string>> {
  const result = await run<{ name: string }>("bill_from_email", { name, ...clean(values) })
  return result.ok ? { ok: true, data: result.data.name } : result
}

// Creating, changing, cancelling and deleting records
export const deleteRecord = async (kind: string, name: string) => run<string>("delete_record", { kind, name })
export const cancelRecord = async (kind: string, name: string) => run<string>("cancel_record", { kind, name })
export const saveInvoice = async (data: Record<string, unknown>) => run<string>("save_invoice", { data })
export const updateBill = async (name: string, values: FormValues) => run<{ name: string }>("update_bill", { name, ...clean(values) })
export const saveItem = async (values: FormValues) => run<string>("save_item", { data: values })
export const setItemActive = async (name: string, active: boolean) => run("set_item_active", { name, active: active ? 1 : 0 })
export const updateCustomer = async (name: string, values: FormValues) => run<string>("update_customer", { name, ...values })
export const createTrainer = async (values: FormValues) =>
  run<string>("create_supplier", { supplier_name: values.supplier_name, supplier_group: "Trainers", supplier_type: "Individual", tax_id: values.tax_id || undefined, tax_withholding_category: "WHT 5% Professional Fees" })
export const submitJournal = async (name: string) => run<string>("submit_journal", { name })
export const markAlertSeen = async (name: string) => run<string>("mark_alert_seen", { name })

// Rentals
export const saveRentalTenant = async (values: FormValues) => run<string>("save_rental_tenant", { data: values })
export const assignRentalTenant = async (unit: string, values: FormValues) => run<string>("assign_rental_tenant", { unit, ...clean(values) })
export const endRentalTenancy = async (unit: string, values: FormValues) => run<string>("end_rental_tenancy", { unit, ...clean(values) })
export const setUnitRent = async (unit: string, values: FormValues) => run<string>("set_unit_rent", { unit, monthly_rent: values.monthly_rent || 0 })
export const startRentBilling = async (unit: string, values: FormValues) => run<string[]>("start_rent_billing", { unit, ...clean(values) })
export const stopRentBilling = async (unit: string) => run<string>("stop_rent_billing", { unit })
export const saveRentalUnit = async (values: FormValues) => run<string>("save_rental_unit", { data: clean(values) })
export const saveRentalProperty = async (values: FormValues) => run<string>("save_rental_property", { data: clean(values) })
export const sendRentRemindersNow = async () => run<{ sent: number; not_sent: { unit: string; why: string }[] }>("send_rent_reminders_now", {})
