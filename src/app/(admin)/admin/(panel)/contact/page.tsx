import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { CONTACT_INFO_FIELDS, PAGE_DOCS } from '@/lib/admin/schema';
import { toFormValues } from '@/lib/admin/fields';
import { savePageDoc, saveSingleton } from '@/lib/admin/actions';
import { loadPageDoc, loadPageHeroForAdmin, loadSingleton } from '@/lib/admin/load';
import { PageHeroCard } from '@/components/admin/PageHeroCard';
import { EntityForm } from '@/components/admin/EntityForm';
import { TopBarEditor } from '@/components/admin/TopBarEditor';
import { PhoneSyncKey, PhoneSyncProvider } from '@/components/admin/PhoneSync';
import { normalizeSiteSettings } from '@/lib/site-settings';

export const metadata: Metadata = { title: 'Contact settings' };

export default async function ContactEditor() {
  const { db } = await requireAdmin();
  const pageLoad = loadPageDoc(db, 'contact');
  const [info, page, settings, hero, bookingHero] = await Promise.all([
    loadSingleton(db, 'contact_info'),
    pageLoad,
    loadPageDoc(db, 'site_settings'),
    // Its page document holds the hero texts shown until the Page hero card saves its own.
    loadPageHeroForAdmin(db, 'contact', pageLoad),
    loadPageHeroForAdmin(db, 'booking'),
  ]);
  const pageFields = [...PAGE_DOCS.contact.fields];
  const phones = (Array.isArray(info?.phones) ? info.phones : []) as { display?: string }[];
  const phoneDisplay = (i: number) => String(phones[i]?.display ?? '');
  return (
    <PhoneSyncProvider>
      <div className="adm-head">
        <div>
          <h1>Contact settings</h1>
          <p className="adm-muted">
            These details are used everywhere on the website — header, footer, WhatsApp buttons, enquiry forms and the{' '}
            <a href="/contact" target="_blank" rel="noopener">
              Contact page
            </a>
            .
          </p>
        </div>
      </div>
      <PageHeroCard pageKey="contact" loaded={hero} />
      <div className="adm-card">
        <h2>Contact details</h2>
        <p className="adm-card-help">Phone numbers, WhatsApp, email, address, map and social links.</p>
        {/* The Top bar card below edits the first two phone numbers; after it saves, this form
            re-mounts with the refreshed numbers (PhoneSync). */}
        <PhoneSyncKey>
          <EntityForm
            fields={CONTACT_INFO_FIELDS}
            initial={toFormValues(CONTACT_INFO_FIELDS, info)}
            action={saveSingleton.bind(null, 'contact_info')}
            submitLabel="Save contact details"
            idPrefix="info"
          />
        </PhoneSyncKey>
      </div>
      <div className="adm-card" id="top-bar">
        <h2>Top bar</h2>
        <p className="adm-card-help">The thin bar above the menu on large screens: phone numbers on the left, Contact Us on the right.</p>
        <TopBarEditor initialBg={normalizeSiteSettings(settings).topbar_bg} initialPrimary={phoneDisplay(0)} initialSecondary={phoneDisplay(1)} />
      </div>
      <div className="adm-card">
        <h2>Contact page texts</h2>
        <p className="adm-card-help">Headings and texts on the public Contact page.</p>
        <EntityForm fields={pageFields} initial={toFormValues(pageFields, page)} action={savePageDoc.bind(null, 'contact', '/admin/contact')} submitLabel="Save Contact page texts" idPrefix="page" />
      </div>
      {/* The Booking page (/booking): its banner and texts. Its form uses the WhatsApp number above. */}
      <PageHeroCard pageKey="booking" loaded={bookingHero} />
    </PhoneSyncProvider>
  );
}
