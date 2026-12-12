/**
 * Calls the enquiry delete endpoints (src/app/api/admin/enquiries). One id: DELETE …/<id>;
 * several: DELETE … with { ids }. Never throws: the result says what happened.
 */
export interface DeleteResult {
  ok: boolean;
  /** Ids that are gone now (deleted, or already missing on a 404). */
  gone: string[];
  message: string;
}

export async function deleteEnquiries(ids: string[]): Promise<DeleteResult> {
  const one = ids.length === 1;
  let res: Response;
  try {
    res = await fetch(one ? `/api/admin/enquiries/${encodeURIComponent(ids[0])}` : '/api/admin/enquiries', {
      method: 'DELETE',
      headers: one ? undefined : { 'Content-Type': 'application/json' },
      body: one ? undefined : JSON.stringify({ ids }),
      credentials: 'same-origin',
    });
  } catch {
    return { ok: false, gone: [], message: 'Could not reach the server. Check the connection and try again.' };
  }
  const body = (await res.json().catch(() => ({}))) as { ok?: boolean; ids?: string[]; message?: string };
  if (res.ok && body.ok) return { ok: true, gone: body.ids ?? ids, message: body.message ?? (one ? 'Enquiry deleted' : `${ids.length} enquiries deleted`) };
  if (res.status === 401) return { ok: false, gone: [], message: 'Your session has ended. Please sign in again, then delete.' };
  if (res.status === 404) return { ok: false, gone: ids, message: body.message ?? 'Already deleted.' };
  return { ok: false, gone: [], message: body.message ?? 'The delete failed. Please try again.' };
}
