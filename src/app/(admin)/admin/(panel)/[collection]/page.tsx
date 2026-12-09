import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { getCollection } from '@/lib/admin/schema';
import { deleteCollectionItem, setPublished } from '@/lib/admin/actions';
import { ConfirmSubmit, PendingSubmit } from '@/components/admin/ConfirmSubmit';
import { GalleryCoverEditor } from '@/components/admin/GalleryCoverEditor';
import { loadPageDoc } from '@/lib/admin/load';
import { normalizeGalleryCover } from '@/lib/gallery-cover';

type Params = Promise<{ collection: string }>;
type Search = Promise<{ deleted?: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  return { title: getCollection((await params).collection)?.label ?? 'Not found' };
}

export default async function CollectionList({ params, searchParams }: { params: Params; searchParams: Search }) {
  const def = getCollection((await params).collection);
  if (!def) notFound();
  const { deleted } = await searchParams;
  const { db } = await requireAdmin();
  const columns = ['id', 'is_published', def.titleColumn, def.orderColumn, def.imageColumn, ...def.listColumns.map((c) => c.column)];
  const { data, error } = await db.from(def.table).select([...new Set(columns)].join(', ')).order(def.orderColumn).order(def.titleColumn);
  const rows = (data ?? []) as unknown as Record<string, unknown>[];
  // Gallery: the page's optional cover image is edited above the list.
  const cover = def.key === 'gallery' ? normalizeGalleryCover(await loadPageDoc(db, 'site_settings')) : null;

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>{def.label}</h1>
          <p className="adm-muted">
            Unpublished items are hidden from the website. Shown on{' '}
            <a href={def.publicPath} target="_blank" rel="noopener">
              {def.publicPath}
            </a>
            .
          </p>
        </div>
        <Link href={`/admin/${def.key}/new`} className="adm-btn">
          + Add {def.singular}
        </Link>
      </div>
      {cover ? (
        <div className="adm-card">
          <GalleryCoverEditor initial={{ image: cover.image, alt: cover.alt }} />
        </div>
      ) : null}
      {deleted ? (
        <div className="adm-flash adm-flash--ok" role="status">
          Deleted.
        </div>
      ) : null}
      {error ? (
        <div className="adm-flash adm-flash--err" role="alert">
          Could not load {def.label.toLowerCase()}: {error.message}
        </div>
      ) : rows.length === 0 ? (
        <div className="adm-card adm-empty">
          <p>No {def.label.toLowerCase()} yet.</p>
          <Link href={`/admin/${def.key}/new`} className="adm-btn">
            Add the first {def.singular}
          </Link>
        </div>
      ) : (
        <div className="adm-table-wrap adm-card" style={{ padding: 0 }}>
          <table className="adm-table">
            <thead>
              <tr>
                <th scope="col">Image</th>
                <th scope="col">Title</th>
                {def.listColumns.map((c) => (
                  <th scope="col" key={c.column}>
                    {c.label}
                  </th>
                ))}
                <th scope="col">Order</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="adm-muted">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const id = String(r.id);
                const title = String(r[def.titleColumn] || '(untitled)');
                const live = r.is_published === true;
                return (
                  <tr key={id}>
                    <td>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {r[def.imageColumn] ? <img src={String(r[def.imageColumn])} alt="" loading="lazy" /> : null}
                    </td>
                    <td>
                      <Link href={`/admin/${def.key}/${id}`}>{title}</Link>
                    </td>
                    {def.listColumns.map((c) => (
                      <td key={c.column}>{String(r[c.column] ?? '')}</td>
                    ))}
                    <td>{String(r[def.orderColumn] ?? '')}</td>
                    <td>
                      <span className={`adm-badge ${live ? 'adm-badge--on' : 'adm-badge--off'}`}>{live ? 'Published' : 'Hidden'}</span>
                    </td>
                    <td>
                      <div className="adm-row-actions">
                        <Link href={`/admin/${def.key}/${id}`} className="adm-btn adm-btn--ghost adm-btn--sm">
                          Edit
                        </Link>
                        <form action={setPublished.bind(null, def.key, id, !live)}>
                          <PendingSubmit>{live ? 'Unpublish' : 'Publish'}</PendingSubmit>
                        </form>
                        <form action={deleteCollectionItem.bind(null, def.key, id)}>
                          <ConfirmSubmit message={`Delete "${title}" permanently? This cannot be undone.`}>Delete</ConfirmSubmit>
                        </form>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
