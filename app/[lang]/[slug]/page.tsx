import type { Metadata, ResolvingMetadata } from "next";
import { notFound } from "next/navigation";
import { businessPageUrl, homeSeo, itemNames, seoMetadata } from "@/lib/business-seo";
import { asLocale } from "@/lib/i18n";
import { getBusiness, getProductsPage, getServicesPage, type PublicBusiness } from "@/lib/public-site";
import { getDictionary } from "../dictionaries";
import BusinessJsonLd from "./business-json-ld";
import ProductList from "./product-list";
import ServiceList from "./service-list";

// sqrtx.co/<address>: the business's public site opens on whichever of products or services it actually lists (see
// tabs.ts's primaryTab; a business that lists both opens on Products, the more built-out of the two so far). The
// layout next to this file draws the top and bottom bars and 404s a business that isn't public. Products is a phone
// design (Figma 2063:8869, "Products Phone new") extended for tablet/desktop. A services-only business opens on its Services
// page (services/page.tsx is the same page at /services for a business that lists both).
// Only the FIRST page of products is built here (and kept, see generateStaticParams in the layout); the list asks for the rest.

// The names in the title and description: the services, or the products of a business that lists only products. (The same saved answers the
// lists are drawn from.)
async function pageSeo(business: PublicBusiness, lang: string) {
  const { business: text } = await getDictionary(asLocale(lang));
  const services = business.provides === "products" ? [] : (await getServicesPage(business.user_id)).items;
  const names = services.length > 0 ? services.map((s) => s.service_name) : (await getProductsPage(business.user_id)).items.map((p) => p.product_name);
  return { services, words: homeSeo(business, itemNames(names), text.seo), servicesLabel: text.pages.services };
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string; slug: string }> }, parent: ResolvingMetadata): Promise<Metadata> {
  const { lang, slug } = await params;
  const business = await getBusiness(slug);
  if (!business) return {};
  return seoMetadata((await pageSeo(business, lang)).words, businessPageUrl(slug, asLocale(lang)), parent);
}

export default async function BusinessHome({ params }: { params: Promise<{ lang: string; slug: string }> }) {
  const { lang, slug } = await params;
  const business = await getBusiness(slug);
  if (!business) notFound();

  // Where the business is and the start of what it says about itself, above the first list (the opening page only).
  // ("New York, New York" is just "New York".)
  const state = business.state_province && business.state_province.toLowerCase() !== business.city.toLowerCase() ? business.state_province : null;
  const intro = { place: [business.city, state].filter(Boolean).join(", "), about: business.about_company, name: business.company_name };

  const seo = await pageSeo(business, lang);
  const jsonLd = <BusinessJsonLd business={business} slug={slug} lang={asLocale(lang)} description={seo.words.description} services={seo.services} servicesLabel={seo.servicesLabel} />;

  if (business.provides === "services") {
    const services = await getServicesPage(business.user_id);
    return (
      <>
        {jsonLd}
        <h1 className="sr-only">{business.company_name}</h1>
        <ServiceList initial={services} userId={business.user_id} slug={slug.toLowerCase()} currency={business.currency} intro={intro} />
      </>
    );
  }

  const initial = await getProductsPage(business.user_id);
  return (
    <>
      {jsonLd}
      <h1 className="sr-only">{business.company_name}</h1>
      <ProductList initial={initial} userId={business.user_id} slug={slug.toLowerCase()} currency={business.currency} intro={intro} />
    </>
  );
}
