import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { HERO_FIELDS, PAGE_DOCS } from '@/lib/admin/schema';
import { toFormValues } from '@/lib/admin/fields';
import { savePageDoc, saveSingleton } from '@/lib/admin/actions';
import { loadPageDoc, loadSingleton } from '@/lib/admin/load';
import { EntityForm } from '@/components/admin/EntityForm';

export const metadata: Metadata = { title: 'Home page' };

export default async function HomeEditor() {
  const { db } = await requireAdmin();
  const [hero, homeAbout, stats] = await Promise.all([loadSingleton(db, 'hero_section'), loadPageDoc(db, 'home_about'), loadPageDoc(db, 'stats')]);
  const aboutFields = [...PAGE_DOCS.home_about.fields];
  const statsFields = [...PAGE_DOCS.stats.fields];

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Home page</h1>
          <p className="adm-muted">The hero at the top of the home page. The preview uses the real website design and updates as you type.</p>
        </div>
      </div>
      <div className="adm-card">
        <h2>Hero</h2>
        <EntityForm fields={HERO_FIELDS} initial={toFormValues(HERO_FIELDS, hero)} action={saveSingleton.bind(null, 'hero')} submitLabel="Save hero" previewUrl="/admin/preview/home" idPrefix="hero" />
      </div>
      <div className="adm-card">
        <h2>“About us” block</h2>
        <EntityForm fields={aboutFields} initial={toFormValues(aboutFields, homeAbout)} action={savePageDoc.bind(null, 'home_about', '/admin/home')} submitLabel="Save block" idPrefix="about" />
      </div>
      <div className="adm-card">
        <h2>Statistics strip</h2>
        <EntityForm fields={statsFields} initial={toFormValues(statsFields, { items: stats ?? [] })} action={savePageDoc.bind(null, 'stats', '/admin/home')} submitLabel="Save statistics" idPrefix="stats" />
      </div>
    </>
  );
}
