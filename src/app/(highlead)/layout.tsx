import Image from "next/image"

/** Highlead's public pages, such as the tractor job form: Highlead's logo, nothing of Quality Care's. */
export default function HighleadLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F3F4FB] px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-lg rounded-3xl bg-white p-6 shadow-sm ring-1 ring-[#E3E5F1] sm:p-8">
        <Image src="/highlead-logo.png" alt="Highlead Solutions" width={1566} height={386} className="mb-6 h-12 w-auto" priority />
        {children}
      </div>
    </div>
  )
}
