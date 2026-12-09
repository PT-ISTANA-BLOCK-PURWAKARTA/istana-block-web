"use client";

import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { setDeliveryStatus } from "@/app/operasional/actions/deliveries";

/** Tombol besar "Mulai perjalanan" di papan muatan (09/12/2026: tanpa langkah "Sudah dimuat"; stok sudah berkurang saat surat jalan dibuat). */
export function LoadButton({ id, to = "berangkat", label = "Mulai perjalanan", className = "btn btn-primary btn-block", back = "/operasional/muatan" }: { id: string; to?: "dimuat" | "dijadwalkan" | "berangkat"; label?: React.ReactNode; className?: string; back?: string }) {
  return (
    <ActionForm action={setDeliveryStatus} className="mu-act">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="to" value={to} />
      <input type="hidden" name="back" value={back} />
      <SubmitButton className={className} pendingText="Mencatat…">{label}</SubmitButton>
    </ActionForm>
  );
}
