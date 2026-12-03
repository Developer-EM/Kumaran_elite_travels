import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { getCollection } from '@/lib/admin/schema';
import { toFormValues } from '@/lib/admin/fields';
import { saveCollectionItem } from '@/lib/admin/actions';
import { EntityForm } from '@/components/admin/EntityForm';

type Params = Promise<{ collection: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const def = getCollection((await params).collection);
  return { title: def ? `New ${def.singular}` : 'Not found' };
}

export default async function NewItem({ params }: { params: Params }) {
  const def = getCollection((await params).collection);
  if (!def) notFound();
  await requireAdmin();
  return (
    <>
      <div className="adm-head">
        <div>
          <p className="adm-muted">
            <Link href={`/admin/${def.key}`}>← {def.label}</Link>
          </p>
          <h1>New {def.singular}</h1>
          <p className="adm-muted">New items start hidden — tick “Published” when it is ready.</p>
        </div>
      </div>
      <div className="adm-card">
        <EntityForm fields={def.fields} initial={toFormValues(def.fields, def.defaults)} action={saveCollectionItem.bind(null, def.key, null)} submitLabel={`Create ${def.singular}`} />
      </div>
    </>
  );
}
