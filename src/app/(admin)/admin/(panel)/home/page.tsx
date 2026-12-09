import Link from 'next/link';
import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { PAGE_DOCS } from '@/lib/admin/schema';
import { toFormValues } from '@/lib/admin/fields';
import { savePageDoc } from '@/lib/admin/actions';
import { loadPageDoc, loadSingleton } from '@/lib/admin/load';
import { normalizeHero } from '@/lib/hero';
import { normalizeHomeSections } from '@/lib/home-sections';
import { optimizedUrl } from '@/lib/images';
import { EntityForm } from '@/components/admin/EntityForm';
import { HeroEditor } from '@/components/admin/HeroEditor';
import { GalleryBackgroundEditor, GoogleReviewLinkEditor, HeroSlidesEditor } from '@/components/admin/HomeSectionsEditors';

export const metadata: Metadata = { title: 'Home page' };

export default async function HomeEditor() {
  const { db } = await requireAdmin();
  const [hero, stats, sectionsDoc, sample] = await Promise.all([
    loadSingleton(db, 'hero_section'),
    loadPageDoc(db, 'stats'),
    loadPageDoc(db, 'home_sections'),
    db.from('gallery_items').select('image').eq('is_published', true).eq('show_in_home_carousel', true).order('sort_order').limit(1).maybeSingle(),
  ]);
  const statsFields = [...PAGE_DOCS.stats.fields];
  const sections = normalizeHomeSections(sectionsDoc);
  const sampleImage = typeof sample.data?.image === 'string' && sample.data.image ? optimizedUrl(sample.data.image, 640) : null;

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
        <p className="adm-card-help">The large image carousel at the top of the home page, with the search bar.</p>
        <HeroEditor initial={normalizeHero(hero)} />
        <HeroSlidesEditor initial={sections.hero_slides} />
      </div>
      <div className="adm-card">
        <h2>Statistics strip</h2>
        <p className="adm-card-help">The row of numbers (years, trips, customers) on the home page.</p>
        <EntityForm fields={statsFields} initial={toFormValues(statsFields, { items: stats ?? [] })} action={savePageDoc.bind(null, 'stats', '/admin/home')} submitLabel="Save statistics" idPrefix="stats" />
      </div>
      <div className="adm-card">
        <h2>Gallery section</h2>
        <p className="adm-card-help">
          The photos themselves are managed under <Link href="/admin/gallery">Gallery</Link>.
        </p>
        <GalleryBackgroundEditor initial={sections.gallery_background} sampleImage={sampleImage} />
      </div>
      <div className="adm-card">
        <h2>Testimonials section</h2>
        <p className="adm-card-help">
          Add, edit, hide or reorder the reviews under <Link href="/admin/testimonials">Customer reviews</Link>.
        </p>
        <GoogleReviewLinkEditor initial={sections.google_review_url} />
      </div>
    </>
  );
}
