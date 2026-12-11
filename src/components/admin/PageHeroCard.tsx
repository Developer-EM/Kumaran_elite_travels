import type { PageHero, PageHeroKey } from '@/lib/page-hero';
import { PageHeroEditor } from './PageHeroEditor';

/**
 * The "Page hero" card. The page loads it (loadPageHeroForAdmin) together with its other data,
 * so the card shows at once with the page.
 */
export function PageHeroCard({ pageKey, loaded }: { pageKey: PageHeroKey; loaded: { hero: PageHero; tableMissing: boolean } }) {
  return (
    <div className="adm-card">
      {loaded.tableMissing ? (
        <div className="adm-flash adm-flash--err" role="alert">
          The database needs an update before this card can save: run supabase/migrations/20261211000000_page_hero.sql in the Supabase SQL Editor.
        </div>
      ) : null}
      <PageHeroEditor pageKey={pageKey} initial={loaded.hero} />
    </div>
  );
}
