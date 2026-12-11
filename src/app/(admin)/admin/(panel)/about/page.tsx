import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { PAGE_DOCS } from '@/lib/admin/schema';
import { toFormValues } from '@/lib/admin/fields';
import { savePageDoc } from '@/lib/admin/actions';
import { loadPageDoc, loadPageHeroForAdmin } from '@/lib/admin/load';
import { EntityForm } from '@/components/admin/EntityForm';
import { PageHeroCard } from '@/components/admin/PageHeroCard';

export const metadata: Metadata = { title: 'About' };

export default async function AboutEditor() {
  const { db } = await requireAdmin();
  const docLoad = loadPageDoc(db, 'about');
  // Until the page has a page_hero row, its hero is the banner and texts kept in page_content.
  const [doc, hero] = await Promise.all([docLoad, loadPageHeroForAdmin(db, 'about', docLoad)]);
  const fields = [...PAGE_DOCS.about.fields];
  return (
    <>
      <div className="adm-head">
        <div>
          <h1>About page</h1>
          <p className="adm-muted">
            Banner, texts and images on{' '}
            <a href="/about" target="_blank" rel="noopener">
              /about
            </a>
            .
          </p>
        </div>
      </div>
      <PageHeroCard pageKey="about" loaded={hero} />
      <div className="adm-card">
        <EntityForm fields={fields} initial={toFormValues(fields, doc)} action={savePageDoc.bind(null, 'about', '/admin/about')} />
      </div>
    </>
  );
}
