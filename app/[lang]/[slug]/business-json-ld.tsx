import { servicePath } from "@/lib/product-url";
import { SITE_ORIGIN, getService, type PublicBusiness } from "@/lib/public-site";
import type { PublicServiceRow } from "@/lib/public-services";
import { US_STATE_LIST, usStateCode } from "@/lib/us-states";
import { businessPageUrl } from "@/lib/business-seo";
import type { Locale } from "@/lib/i18n";

// Describes the business to search engines (schema.org LocalBusiness, JSON-LD). Only what the public pages already show; no ratings, reviews
// or opening hours (the hours a business types are free text).

// The list of services does not say where each one is done, so the first few are read one by one (the same saved answers as their own pages).
const AREA_SERVICES = 6;

// The business's own city, the cities its services list and the states they cover as a whole (see lib/service-area.ts).
async function areaServed(business: PublicBusiness, services: PublicServiceRow[]) {
  const us = business.country_code === "US";
  const details = await Promise.all(services.slice(0, AREA_SERVICES).map((s) => getService(s.id, business.user_id).catch(() => null)));
  const own = us && business.state_province ? `${business.city}, ${usStateCode(business.state_province)}` : business.city;
  const cities = new Set([own, ...details.flatMap((d) => d?.served_cities ?? []).map((c) => (c.state_code ? `${c.name}, ${c.state_code}` : c.name))].filter(Boolean));
  const states = new Set(details.flatMap((d) => d?.served_states ?? []));
  return [
    ...[...cities].map((name) => ({ "@type": "City", name })),
    ...[...states].map((code) => ({ "@type": "State", name: US_STATE_LIST.find((s) => s.code === code)?.name ?? code })),
  ];
}

export default async function BusinessJsonLd({
  business,
  slug,
  lang,
  description,
  services,
  servicesLabel,
}: {
  business: PublicBusiness;
  slug: string;
  lang: Locale;
  description: string;
  services: PublicServiceRow[];
  servicesLabel: string;
}) {
  const url = businessPageUrl(slug, lang);
  const photo = services.find((s) => s.image)?.image?.detail.webp;
  const images = [business.logo?.webp, photo].filter(Boolean);
  const area = services.length > 0 ? await areaServed(business, services) : [];

  // JSON.stringify leaves out the values that are undefined.
  const data = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": `${url}#business`,
    name: business.company_name,
    url,
    description,
    telephone: business.phone || undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: business.street_address || undefined,
      addressLocality: business.city || undefined,
      addressRegion: business.state_province || undefined,
      postalCode: business.postal_code || undefined,
      addressCountry: business.country_code || undefined,
    },
    areaServed: area.length > 0 ? area : undefined,
    logo: business.logo?.webp,
    image: images.length > 0 ? images : undefined,
    hasOfferCatalog:
      services.length > 0
        ? {
            "@type": "OfferCatalog",
            name: servicesLabel,
            itemListElement: services.map((s) => ({
              "@type": "Offer",
              itemOffered: { "@type": "Service", name: s.service_name, url: `${SITE_ORIGIN}${servicePath(slug.toLowerCase(), s, lang)}` },
            })),
          }
        : undefined,
  };

  // "<" is escaped so that nothing a business wrote can end the script early.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
