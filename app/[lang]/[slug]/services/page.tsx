import type { Metadata, ResolvingMetadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { businessPageUrl, itemNames, seoMetadata, servicesSeo } from "@/lib/business-seo";
import { getDictionary } from "../../dictionaries";
import { getBusiness, getServicesPage } from "@/lib/public-site";
import ServiceList from "../service-list";
import { asLocale, businessBase } from "@/lib/i18n";

// sqrtx.co/<address>/services: the business's services. A business that lists ONLY services has this page at its own address
// (see tabs.ts's primaryTab and page.tsx), so this address goes there instead of showing the same page twice. A business that
// lists only products has no services: the page says so (the API shows none, see GET /service/summary).
// Only the FIRST page is built here (and kept, see generateStaticParams in the layout); the list asks for the rest.
export async function generateMetadata({ params }: { params: Promise<{ lang: string; slug: string }> }, parent: ResolvingMetadata): Promise<Metadata> {
  const { lang, slug } = await params;
  const business = await getBusiness(slug);
  if (!business) return {};
  const { business: text } = await getDictionary(asLocale(lang));
  const names = itemNames((await getServicesPage(business.user_id)).items.map((s) => s.service_name));
  return seoMetadata(servicesSeo(business, names, text.seo), businessPageUrl(slug, asLocale(lang), "/services"), parent);
}

export default async function ServicesPage({ params }: { params: Promise<{ lang: string; slug: string }> }) {
  const { lang: langPart, slug } = await params;
  const business = await getBusiness(slug);
  if (!business) notFound();
  if (business.provides === "services") permanentRedirect(businessBase(slug.toLowerCase(), asLocale(langPart)));

  const initial = await getServicesPage(business.user_id);
  return (
    <>
      <h1 className="sr-only">{business.company_name}</h1>
      <ServiceList initial={initial} userId={business.user_id} slug={slug.toLowerCase()} currency={business.currency} />
    </>
  );
}
