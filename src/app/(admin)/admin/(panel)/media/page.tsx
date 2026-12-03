import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { deleteImage } from '@/lib/admin/actions';
import { MEDIA_BUCKET } from '@/lib/admin/media';
import { ConfirmSubmit } from '@/components/admin/ConfirmSubmit';
import { MediaUploader } from '@/components/admin/MediaUploader';

export const metadata: Metadata = { title: 'Images' };

type Search = Promise<{ deleted?: string; inuse?: string }>;

export default async function MediaLibrary({ searchParams }: { searchParams: Search }) {
  const { deleted, inuse } = await searchParams;
  const { db } = await requireAdmin();
  const { data, error } = await db.storage.from(MEDIA_BUCKET).list('uploads', { limit: 500, sortBy: { column: 'created_at', order: 'desc' } });
  const files = (data ?? []).filter((f) => f.id && f.name !== '.emptyFolderPlaceholder');

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Images</h1>
          <p className="adm-muted">
            Images uploaded through the admin. Copy an image&apos;s URL into any image field or slideshow line. The original site images in /assets are part of the
            website files and are not listed here.
          </p>
        </div>
      </div>
      {deleted ? (
        <div className="adm-flash adm-flash--ok" role="status">
          Image deleted.
        </div>
      ) : null}
      {inuse ? (
        <div className="adm-flash adm-flash--err" role="alert">
          That image is still used on the website, so it was not deleted. Replace it wherever it is used first.
        </div>
      ) : null}
      <div className="adm-card" style={{ marginBottom: 20 }}>
        <MediaUploader />
      </div>
      {error ? (
        <div className="adm-flash adm-flash--err" role="alert">
          Could not list images: {error.message}
        </div>
      ) : files.length === 0 ? (
        <div className="adm-card adm-empty">No uploaded images yet.</div>
      ) : (
        <div className="adm-media">
          {files.map((f) => {
            const path = `uploads/${f.name}`;
            const url = db.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
            return (
              <figure key={f.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="" loading="lazy" />
                <figcaption>
                  <input className="adm-input adm-copy" readOnly value={url} aria-label={`URL of ${f.name}`} />
                  <span className="adm-muted">{Math.round(((f.metadata?.size as number) ?? 0) / 1024)} KB</span>
                  <form action={deleteImage.bind(null, path)}>
                    <ConfirmSubmit message="Delete this image? Images still used on the website cannot be deleted.">Delete</ConfirmSubmit>
                  </form>
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}
    </>
  );
}
