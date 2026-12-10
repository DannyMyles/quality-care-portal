"use client"

import { useRef, useState, type ReactElement } from "react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface ConfirmDialogProps {
  trigger: ReactElement
  triggerLabel?: string
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
  onConfirm: () => void | Promise<void>
}

/**
 * Generic "are you sure" dialog for actions that mutate state (approve /
 * reject / cancel / deactivate). Keeps the confirmation copy + destructive
 * styling consistent across every maker-checker and admin action.
 */
export function ConfirmDialog({
  trigger,
  triggerLabel,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive,
  onConfirm,
}: ConfirmDialogProps) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  // Set at once on the first click, unlike state, so a quick second click can't run it again. Opening the dialog
  // afresh clears it.
  const fired = useRef(false)
  const openChange = (next: boolean) => {
    if (next) {
      fired.current = false
      setBusy(false)
    }
    setOpen(next)
  }
  // Close at once and run it once: the button that opened this shows the progress.
  const confirm = () => {
    if (fired.current) return
    fired.current = true
    setBusy(true)
    setOpen(false)
    void onConfirm()
  }
  return (
    <AlertDialog open={open} onOpenChange={openChange}>
      {triggerLabel ? <AlertDialogTrigger render={trigger}>{triggerLabel}</AlertDialogTrigger> : <AlertDialogTrigger render={trigger} />}
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description && (
            <AlertDialogDescription>{description}</AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            onClick={confirm}
            disabled={busy}
            className={cn(destructive && buttonVariants({ variant: "destructive" }))}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
