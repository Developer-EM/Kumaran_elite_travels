/**
 * Font Awesome classes included in the self-hosted icon font (public/css/fonts.css). A page that
 * uses any other one also loads the full library (layout.ts), so no icon can go missing.
 */
const SUBSET = new Set(
  (
    'arrow-left arrow-right arrow-up award baby battery-full bed binoculars bolt briefcase broom building ' +
    'bullseye bus bus-alt calendar calendar-alt calendar-check camera campground car car-side chair ' +
    'charging-station check check-circle chevron-down chevron-left chevron-right chevron-up child church ' +
    'circle city clock cloud-sun coffee cog comments compass couch credit-card door-open dot-circle ' +
    'envelope eye facebook-f fire first-aid fish gas-pump gift glass-cheers globe gopuram handshake ' +
    'headphones headset heart hiking hotel id-card info-circle instagram key landmark language leaf ' +
    'location-arrow lock luggage-cart map map-marked-alt map-marker-alt medal message minus moon mosque ' +
    'mountain music om paper-plane percent phone phone-alt place-of-worship plane plane-arrival ' +
    'plane-departure plug plus receipt road route rupee-sign satellite-dish shield shield-alt ship ' +
    'shopping-bag shuttle-van sliders-h smile-beam snowflake spa spinner star suitcase suitcase-rolling ' +
    'sun swimmer tachometer-alt tag tags taxi thumbs-up ticket-alt times tools train tree tv ' +
    'umbrella-beach user user-check user-friends user-shield user-tie users utensils volume-up wallet ' +
    'water whatsapp wheelchair wifi wind spin '
  ).trim().split(' '),
);

/** Whether the page's HTML uses a Font Awesome icon that is not in the subset. */
export function needsFullIconFont(pageHtml: string): boolean {
  for (const [, classes] of pageHtml.matchAll(/<i class="([^"]*)"/g)) {
    for (const c of classes.split(/\s+/)) {
      if (c.startsWith('fa-') && !SUBSET.has(c.slice(3))) return true;
      if (c === 'fa' || c === 'fal' || c === 'fad' || c === 'fat') return true; // other styles
    }
  }
  return false;
}
