'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ConfirmDialog } from './ConfirmDialog';
import { ToastRegion, useToast } from './Toast';
import { deleteEnquiries } from './delete-enquiries';

/** "Delete" on an enquiry's own page: confirm, delete, back to the list ("Enquiry deleted"). */
export function EnquiryDeleteButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const { toast, setToast, close } = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    const result = await deleteEnquiries([id]);
    if (result.gone.length) {
      // Deleted (or already gone): the list says so.
      router.replace('/admin/enquiries?deleted=1');
      return;
    }
    setBusy(false);
    setOpen(false);
    setToast({ ok: false, text: result.message });
  }

  return (
    <>
      <button type="button" className="adm-btn adm-btn--danger" onClick={() => setOpen(true)}>
        Delete
      </button>
      <ConfirmDialog
        open={open}
        title="Delete enquiry?"
        message={`Delete this enquiry from ${name || 'this customer'}? This cannot be undone.`}
        confirmLabel="Delete"
        busy={busy}
        onCancel={() => setOpen(false)}
        onConfirm={run}
      />
      <ToastRegion toast={toast} onClose={close} />
    </>
  );
}
