import type { Change } from "@/lib/frappe/types"

/** A change's fields as "Field: old → new". Keys and passwords only ever say "changed". */
export function Changes({ changes }: { changes: Change[] }) {
  if (!changes.length) return <span className="text-[#6A6C8C]">—</span>
  return (
    <ul className="flex max-w-xl flex-col gap-0.5 text-sm">
      {changes.map((change, index) => (
        <li key={`${change.field}${index}`} className="break-words">
          <span className="text-[#6A6C8C]">{change.field}: </span>
          {change.old && <span className="text-[#87000A] line-through decoration-[#87000A]/40">{change.old}</span>}
          {change.old && change.new && <span aria-label="changed to" className="px-1 text-[#6A6C8C]">→</span>}
          {change.new && <span className="font-medium text-[#12133D]">{change.new}</span>}
        </li>
      ))}
    </ul>
  )
}
