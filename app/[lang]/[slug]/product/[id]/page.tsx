import type { Metadata, ResolvingMetadata } from "next";
import { idFromSegment, productSegment } from "@/lib/product-url";
import { getBusiness, getProduct } from "@/lib/public-site";
import { businessPageUrl, productSeo, seoMetadata } from "@/lib/business-seo";
import { getDictionary } from "../../../dictionaries";
import { BusinessProduct } from "./business-product";
import { asLocale } from "@/lib/i18n";

// A product's own page: sqrtx.co/<address>/product/<name>-<id> (lib/product-url.ts: the id at the end finds the product, the name is
// for people and search engines; a bare id, or an old name after a rename, is redirected to the current address, so a product has
// one address only). The layout next to the list (../../layout.tsx) draws the top and
// bottom bars and 404s a business that isn't public; this 404s a product that isn't shown to the public (the API says
// so: its owner's registration isn't finished, the trial is over, the business no longer offers products) or that
// belongs to another business than the address says.
// Cacheable: no address is built ahead of time (an empty list), but each one is built on its FIRST visit and the finished
// page is then kept and handed to every visitor (and to a CDN in front of the site) until it is renewed: after a minute (the
// API answers it is built from are kept for 60 seconds, see lib/public-site.ts) or as soon as its owner saves something
// (lib/refresh-public-page.ts clears the answers' labels, and with them this page). Without this the page was rendered again for every
// single visit and sent "private, no-cache", which no CDN may keep.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string; slug: string; id: string }> }, parent: ResolvingMetadata): Promise<Metadata> {
  const { lang: langPart, slug, id: segment } = await params;
  const lang = asLocale(langPart);
  const id = idFromSegment(segment);
  if (!id) return {};
  const business = await getBusiness(slug);
  if (!business) return {};
  const product = await getProduct(id, business.user_id);
  if (!product || product.user_id !== business.user_id) return {};
  const { business: text } = await getDictionary(lang);
  // The canonical address is the product's one address, whichever form of it was asked for.
  const url = `${businessPageUrl(slug, lang)}/product/${productSegment(product.product_name, product.id)}`;
  return seoMetadata(productSeo(business, product, text.seo), url, parent);
}

export default async function ProductPage({ params }: { params: Promise<{ lang: string; slug: string; id: string }> }) {
  const { lang, slug, id } = await params;
  return <BusinessProduct lang={lang} slug={slug} segment={id} />;
}
