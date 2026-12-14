"use client";
import { useFormStatus } from "react-dom";

export function SubmitButton({ children, pendingLabel, className, ariaLabel, formAction }: {
  children: React.ReactNode; pendingLabel: string; className?: string; ariaLabel?: string;
  formAction?: (data: FormData) => void | Promise<void>;
}) {
  const { pending } = useFormStatus();
  return <button className={className} aria-label={ariaLabel} disabled={pending} formAction={formAction}>
    {pending && <span className="button-spinner" aria-hidden="true" />}{pending ? pendingLabel : children}
  </button>;
}
