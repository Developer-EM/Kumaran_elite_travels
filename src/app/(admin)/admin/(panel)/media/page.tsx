import Link from 'next/link';
import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { deleteImage } from '@/lib/admin/actions';
import { MEDIA_BUCKET } from '@/lib/admin/media';
import { ConfirmSubmit } from '@/components/admin/ConfirmSubmit';
import { MediaUploader } from '@/components/admin/MediaUploader';
import { optimizedUrl } from '@/lib/images';

/** Images per page. */
const IMAGES_PER_PAGE = 60;

export const metadata: Metadata = { title: 'Images' };

type Search = Promise<{ deleted?: string; inuse?: string; page?: string }>;

export default async function MediaLibrary({ searchParams }: { searchParams: Search }) {
  const { deleted, inuse, page: pageParam } = await searchParams;
  const page = Math.max(1, Math.floor(Number(pageParam)) || 1);
  const { db } = await requireAdmin();
  // One more than a page, to know whether there is a next page.
  const { data, error } = await db.storage
    .from(MEDIA_BUCKET)
    .list('uploads', { limit: IMAGES_PER_PAGE + 1, offset: (page - 1) * IMAGES_PER_PAGE, sortBy: { column: 'created_at', order: 'desc' } });
  const hasNext = (data ?? []).length > IMAGES_PER_PAGE;
  const files = (data ?? []).slice(0, IMAGES_PER_PAGE).filter((f) => f.id && f.name !== '.emptyFolderPlaceholder');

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
                <img
                  src={optimizedUrl(url, 384)}
                  srcSet={`${optimizedUrl(url, 384)} 384w, ${optimizedUrl(url, 640)} 640w`}
                  sizes="(max-width: 480px) 100vw, 300px"
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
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
      {page > 1 || hasNext ? (
        <nav className="adm-row-actions" aria-label="Image pages" style={{ marginTop: 16 }}>
          {page > 1 ? (
            <Link href={page > 2 ? `/admin/media?page=${page - 1}` : '/admin/media'} className="adm-btn adm-btn--ghost adm-btn--sm">
              ← Newer
            </Link>
          ) : null}
          <span className="adm-muted">Page {page}</span>
          {hasNext ? (
            <Link href={`/admin/media?page=${page + 1}`} className="adm-btn adm-btn--ghost adm-btn--sm">
              Older →
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}
