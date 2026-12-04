import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { PAGE_DOCS } from '@/lib/admin/schema';
import { toFormValues } from '@/lib/admin/fields';
import { savePageDoc } from '@/lib/admin/actions';
import { loadPageDoc, loadSingleton } from '@/lib/admin/load';
import { normalizeHero } from '@/lib/hero';
import { EntityForm } from '@/components/admin/EntityForm';
import { HeroEditor } from '@/components/admin/HeroEditor';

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
          <p className="adm-muted">The image at the top of the home page (with the search bar), and the blocks below it. The preview uses the real website design and updates as you edit.</p>
        </div>
      </div>
      <div className="adm-card">
        <h2>Home hero</h2>
        <HeroEditor initial={normalizeHero(hero)} />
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
