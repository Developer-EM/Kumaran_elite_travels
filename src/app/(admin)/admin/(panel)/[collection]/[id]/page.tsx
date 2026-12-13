import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { getCollection } from '@/lib/admin/schema';
import { toFormValues } from '@/lib/admin/fields';
import { deleteCollectionItem, saveCollectionItem } from '@/lib/admin/actions';
import { EntityForm } from '@/components/admin/EntityForm';
import { ConfirmSubmit } from '@/components/admin/ConfirmSubmit';

type Params = Promise<{ collection: string; id: string }>;
type Search = Promise<{ saved?: string }>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const def = getCollection((await params).collection);
  return { title: def ? `Edit ${def.singular}` : 'Not found' };
}

export default async function EditItem({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { collection, id } = await params;
  const def = getCollection(collection);
  if (!def || !UUID.test(id)) notFound();
  const { saved } = await searchParams;
  const { db } = await requireAdmin();
  const { data, error } = await db.from(def.table).select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(`Could not load the ${def.singular}: ${error.message}`);
  if (!data) notFound();
  const title = String(data[def.titleColumn] || '(untitled)');

  return (
    <>
      <div className="adm-head">
        <div>
          <p className="adm-muted">
            <Link href={`/admin/${def.key}`}>← {def.label}</Link>
          </p>
          <h1>{title}</h1>
          <p className="adm-muted">
            {data.is_published ? 'Published' : 'Hidden from the website'} · Shown on{' '}
            <a href={def.publicPath} target="_blank" rel="noopener">
              {def.publicPath}
            </a>
          </p>
        </div>
        <form action={deleteCollectionItem.bind(null, def.key, id)}>
          <ConfirmSubmit message={`Delete "${title}" permanently? This cannot be undone.`} className="adm-btn adm-btn--danger">
            Delete {def.singular}
          </ConfirmSubmit>
        </form>
      </div>
      <div className="adm-card">
        <EntityForm
          fields={def.fields}
          initial={toFormValues(def.fields, data)}
          action={saveCollectionItem.bind(null, def.key, id)}
          flash={saved ? (data.is_published ? 'Created. It is now on the website.' : 'Created and saved. It stays hidden until you turn on “Show on website”.') : undefined}
          cancelHref={`/admin/${def.key}`}
        />
      </div>
    </>
  );
}
