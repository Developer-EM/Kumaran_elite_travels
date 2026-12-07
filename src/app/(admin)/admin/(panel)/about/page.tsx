import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { PAGE_DOCS } from '@/lib/admin/schema';
import { toFormValues } from '@/lib/admin/fields';
import { savePageDoc } from '@/lib/admin/actions';
import { loadPageDoc } from '@/lib/admin/load';
import { EntityForm } from '@/components/admin/EntityForm';
import { AboutBannerEditor } from '@/components/admin/AboutBannerEditor';
import { normalizeAboutBanner } from '@/lib/about-banner';
import type { AboutPageContent } from '@/content/types';

export const metadata: Metadata = { title: 'About' };

export default async function AboutEditor() {
  const { db } = await requireAdmin();
  const doc = await loadPageDoc(db, 'about');
  const fields = [...PAGE_DOCS.about.fields];
  const banner = normalizeAboutBanner((doc ?? {}) as AboutPageContent);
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
      <div className="adm-card">
        <AboutBannerEditor initial={banner} />
      </div>
      <div className="adm-card">
        <EntityForm fields={fields} initial={toFormValues(fields, doc)} action={savePageDoc.bind(null, 'about', '/admin/about')} />
      </div>
    </>
  );
}
