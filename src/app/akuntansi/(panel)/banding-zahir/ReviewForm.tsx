"use client";

import { ActionForm } from "@/components/admin/ActionForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { reviewItem } from "./actions";

/** Review satu selisih: hasil (belum / sudah dicek / perlu koreksi) + catatan. */
export function ReviewForm({ id, review, note }: { id: string; review: string; note: string }) {
  return (
    <ActionForm action={reviewItem} className="no-print" style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
      <input type="hidden" name="id" value={id} />
      <select name="review" defaultValue={review} aria-label="Hasil review" style={{ minWidth: 130 }}>
        <option value="belum">Belum dicek</option>
        <option value="oke">Sudah dicek (oke)</option>
        <option value="koreksi">Perlu koreksi</option>
      </select>
      <input name="note" defaultValue={note} placeholder="catatan" aria-label="Catatan review" maxLength={500} style={{ minWidth: 160, flex: 1 }} />
      <SubmitButton className="btn btn-ghost btn-sm" pendingText="…">Simpan</SubmitButton>
    </ActionForm>
  );
}
