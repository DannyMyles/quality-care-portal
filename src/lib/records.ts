/** Where each kind of record opens in the portal, for links from the audit log and alerts. */
const PATHS: Record<string, string> = {
  "Sales Invoice": "/invoices/",
  "Purchase Invoice": "/bills/",
  "Journal Entry": "/books/journals/",
  "Supplier": "/suppliers/",
  "Trainee": "/trainees/",
  "Training Batch": "/batches/",
  "Tractor Hire Log": "/tractor/",
  "Equipment Hire Record": "/hires/",
  "Recurring Charge": "/recurring/",
  "Asset": "/equipment/",
  "Rental Unit": "/rentals/",
}

export function recordPath(doctype?: string | null, name?: string | null) {
  return doctype && name && PATHS[doctype] ? `${PATHS[doctype]}${encodeURIComponent(name)}` : null
}
