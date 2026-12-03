import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { CONTACT_INFO_FIELDS, PAGE_DOCS } from '@/lib/admin/schema';
import { toFormValues } from '@/lib/admin/fields';
import { savePageDoc, saveSingleton } from '@/lib/admin/actions';
import { loadPageDoc, loadSingleton } from '@/lib/admin/load';
import { EntityForm } from '@/components/admin/EntityForm';

export const metadata: Metadata = { title: 'Contact settings' };

export default async function ContactEditor() {
  const { db } = await requireAdmin();
  const [info, page] = await Promise.all([loadSingleton(db, 'contact_info'), loadPageDoc(db, 'contact')]);
  const pageFields = [...PAGE_DOCS.contact.fields];
  return (
    <>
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
      <div className="adm-card">
        <EntityForm fields={CONTACT_INFO_FIELDS} initial={toFormValues(CONTACT_INFO_FIELDS, info)} action={saveSingleton.bind(null, 'contact_info')} submitLabel="Save contact details" idPrefix="info" />
      </div>
      <div className="adm-card">
        <EntityForm fields={pageFields} initial={toFormValues(pageFields, page)} action={savePageDoc.bind(null, 'contact', '/admin/contact')} submitLabel="Save Contact page texts" idPrefix="page" />
      </div>
    </>
  );
}
