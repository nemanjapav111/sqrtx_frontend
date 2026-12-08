import { cache } from "react";
import type { BillingPlans } from "@/lib/billing-format";
import { emptyFeedCompaniesPage, emptyFeedPage, emptyFeedServicesPage, feedQuery, type FeedCompaniesPage, type FeedPage, type FeedServicesPage } from "@/lib/feed";
import { emptyProductsPage, productsPageQuery, type PublicProductsPage } from "@/lib/public-products";
import type { ServicePriceType } from "@/lib/price";
import { emptyServicesPage, servicesPageQuery, type PublicServicesPage } from "@/lib/public-services";

// Reading what visitors see (a business's public page), on the server. No login: these API routes are public. The
// pages that use this are server components, so it doesn't use lib/api.ts (that one belongs to the logged-in browser).
// The API's rules are in API.md in the backend ("What the public sees").

// API_INTERNAL_URL (server only, optional, e.g. http://127.0.0.1:3000): where this server reaches the API directly, skipping the CDN, whose bot
// challenge answers the server's own requests with 403. Browsers keep using NEXT_PUBLIC_API_URL.
const API_URL = process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL;

// What GET /business-profile/by-url/:slug returns (only the parts the public page uses).
export interface PublicBusiness {
  user_id: string;
  company_name: string;
  business_category: string; // the id of a category, see getCategoryNames
  company_url: string;
  about_company: string | null;
  provides: "products" | "services" | "both";
  // How to reach the business (the "View Contact" button of a product page shows these). Only the email is required.
  contact_email: string;
  phone: string | null;
  hours: string | null;
  formatted_address: string;
  // The address in parts and where it is on the map (the Contact page shows them; coordinates is GeoJSON: [longitude, latitude]).
  street_address: string | null;
  city: string;
  state_province: string | null;
  postal_code: string | null;
  country_code: string; // two letters, e.g. "US"
  currency: string; // what the prices of its products and services are in (ISO 4217, e.g. "USD")
  coordinates: { type: "Point"; coordinates: [number, number] } | null;
  facebook_link: string | null;
  instagram_link: string | null;
  // width and height: pixels of these files. null only for a logo saved before the API kept them.
  // placeholder: a tiny WebP data URI that becomes the blurred preview, null for a logo saved before the API made them.
  logo: { avif: string; webp: string; width: number | null; height: number | null; placeholder: string | null } | null;
}

// One image of a product; `urls.card` is the size for the product card (fits inside 604 x 604, shown at 302 x 302),
// `urls.detail` the size for the product's own page (fits inside 1536 x 900), `urls.full` the one for the photo viewer (fits inside 2400 x 2400: the picture as it was uploaded).
export interface PublicProductImage {
  id: string;
  is_primary: boolean;
  // A tiny WebP data URI that becomes the blurred preview; null for an image saved before the API made them.
  placeholder: string | null;
  sort_order: number;
  // `card3x` and `detail3x`: the card and the detail picture at three times their box, AVIF only, for screens denser than 2x (missing on a photo saved before they existed).
  urls: {
    card?: { avif: string; webp: string }; // a product has it; a service has no card (its rows use detail)
    thumb?: { avif: string; webp: string }; // the small square for the thumbnails (270 x 270)
    card3x?: { avif: string };
    detail: { avif: string; webp: string };
    detail3x?: { avif: string };
    full: { avif: string; webp: string };
  };
}

// What GET /product?user_id=... returns for each product. `price` can arrive as a string (a Postgres numeric) or null.
export interface PublicProduct {
  id: string;
  product_name: string;
  price: number | string | null;
  category: string;
  description: string;
  images: PublicProductImage[];
}

// Answers the JSON, `null` when the API says 404 (nothing there, or not public), and throws for any other problem
// so the page shows an error instead of pretending the business doesn't exist.
// `revalidate`: Next keeps the answer for this many seconds, so a busy page doesn't ask the API on every visit. It also
// bounds how long a page stays visible after a trial ends (the API hides it at once, the site catches up).
// `tags`: labels on the saved answer, so it can be thrown away on demand before the time is up (see
// lib/refresh-public-page.ts): the owner's own changes show at once, while visitors keep getting saved copies.
async function getJson<T>(path: string, revalidate: number, tags: string[] = []): Promise<T | null> {
  if (!API_URL) throw new Error("Missing NEXT_PUBLIC_API_URL (see .env.local).");
  const response = await fetch(`${API_URL}${path}`, { next: { revalidate, tags } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`The API answered ${response.status} for ${path}`);
  return (await response.json()) as T;
}

// How long a saved answer may live at most (12 hours). Changes are cleared on demand (owner saves: lib/refresh-public-page.ts; the API hiding, showing or
// deleting a business: app/api/revalidate-business), so this only heals a missed call.
const REVALIDATE_BACKSTOP = 43200;

// The labels of the saved answers. An address is lowercase everywhere it is stored, so the label is too.
export const businessTag = (slug: string) => `business:${slug.toLowerCase()}`;
export const productsTag = (userId: string) => `products:${userId}`;
export const servicesTag = (userId: string) => `services:${userId}`;
// The home page's list (all businesses' products): one label for every country's copy.
export const feedTag = "feed";

// An address that could never belong to a business (see the company URL rules in the API): no need to ask.
export const isPossibleSlug = (slug: string) => /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(slug);

// cache(): the layout and the page both ask for the same business in one request, and only one call is made.
export const getBusiness = cache((slug: string) =>
  isPossibleSlug(slug.toLowerCase())
    ? getJson<PublicBusiness>(`/business-profile/by-url/${encodeURIComponent(slug)}`, REVALIDATE_BACKSTOP, [businessTag(slug)])
    : Promise.resolve(null),
);

// What GET /product/:id returns: a product with ALL its images, in order (the list has them too, each with the same sizes).
export interface PublicProductDetail extends PublicProduct {
  user_id: string;
}

// A product id is a UUID: anything else could never be found, so it isn't even asked for (the API would answer 400).
export const isProductId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

// The FIRST page of the business's product list (24 cards, with the categories for the filter): what the public page is built
// from. The next pages, and any search or category, are asked for by the browser (lib/public-products.ts). Only what a card
// shows is sent, see GET /product/summary in the API notes. Nothing found (a hidden business) is an empty page.
export const getProductsPage = cache(
  async (userId: string) =>
    (await getJson<PublicProductsPage>(`/product/summary?${productsPageQuery(userId, {})}`, REVALIDATE_BACKSTOP, [productsTag(userId)])) ?? emptyProductsPage,
);

// The FIRST page of the business's service list (24 rows, with the categories for the filter), the services' version of the above: see
// GET /service/summary in the API notes. The next pages, and any search or category, are asked for by the browser.
export const getServicesPage = cache(
  async (userId: string) =>
    (await getJson<PublicServicesPage>(`/service/summary?${servicesPageQuery(userId, {})}`, REVALIDATE_BACKSTOP, [servicesTag(userId)])) ?? emptyServicesPage,
);

// The FIRST page of the home page's list (the newest products of every business, in one country or in all of them), with the lists for the
// two pickers: see GET /feed/products in the API notes. The next pages, and any search or filter, are asked for by the browser.
export const getFeedPage = cache(async (country: string) => (await getJson<FeedPage>(`/feed/products?${feedQuery({ country })}`, REVALIDATE_BACKSTOP, [feedTag])) ?? emptyFeedPage);

// The same for the Companies page (GET /feed/companies).
export const getFeedCompaniesPage = cache(
  async (country: string) => (await getJson<FeedCompaniesPage>(`/feed/companies?${feedQuery({ country })}`, REVALIDATE_BACKSTOP, [feedTag])) ?? emptyFeedCompaniesPage,
);

// The same for the Services page (GET /feed/services).
export const getFeedServicesPage = cache(
  async (country: string) => (await getJson<FeedServicesPage>(`/feed/services?${feedQuery({ country })}`, REVALIDATE_BACKSTOP, [feedTag])) ?? emptyFeedServicesPage,
);

// What GET /service/:id returns: a service with ALL its images, in order (the same sizes as a product's).
export interface PublicServiceDetail {
  id: string;
  service_name: string;
  price: number | string | null;
  price_type: ServicePriceType; // what the price means: exact, from, per hour, per visit
  category: string;
  description: string;
  duration: string | null; // how long it takes (optional)
  service_area: string | null; // where the business works (optional; services saved before the cities existed)
  served_cities?: { id: number; name: string; state_code: string | null }[]; // the cities it serves besides its business's own
  served_states?: string[]; // US states it covers as a whole (codes)
  user_id: string;
  images: PublicProductImage[];
}

// `userId`: the business the page is under (the caller must check the service really belongs to it). One small request for this one
// service (the service's own page needs its whole description and all its photos, which the light list doesn't have).
export const getService = cache((id: string, userId: string) =>
  isProductId(id) ? getJson<PublicServiceDetail>(`/service/${id}`, REVALIDATE_BACKSTOP, [servicesTag(userId)]) : Promise.resolve(null),
);

// `userId`: the business the page is under (the caller must check the product really belongs to it). One small request for
// this one product (the product's own page needs its description and all its photos, which the light list doesn't have).
export const getProduct = cache((id: string, userId: string) =>
  isProductId(id) ? getJson<PublicProductDetail>(`/product/${id}`, REVALIDATE_BACKSTOP, [productsTag(userId)]) : Promise.resolve(null),
);

// A product asked for by its id ALONE (a product's page in the sqrtx marketplace, app/(sqrtx)/product/[id]: the address has no business in it)
// and the business that owns it, by the owner's id. Their saved copies carry the home page's label: the owner's save clears it
// (lib/refresh-public-page.ts), and the business is not known before the product has been read.
export const getProductAnywhere = cache((id: string) => (isProductId(id) ? getJson<PublicProductDetail>(`/product/${id}`, REVALIDATE_BACKSTOP, [feedTag]) : Promise.resolve(null)));
export const getServiceAnywhere = cache((id: string) => (isProductId(id) ? getJson<PublicServiceDetail>(`/service/${id}`, REVALIDATE_BACKSTOP, [feedTag]) : Promise.resolve(null)));
export const getBusinessByUserId = cache((userId: string) =>
  isProductId(userId) ? getJson<PublicBusiness>(`/business-profile/${userId}`, REVALIDATE_BACKSTOP, [feedTag]) : Promise.resolve(null),
);

/** The name of a business category from its id ("supplements" -> "Vitamins & supplements"), or null if unknown. */
export const getCategoryName = cache(async (id: string) => {
  const categories = await getJson<{ id: string; name: string }[]>("/business-profile/categories", 300);
  return categories?.find((c) => c.id === id)?.name ?? null;
});

// ---------- for search engines (app/sitemap.ts, app/robots.ts) ----------

// Where the site lives on the web: the addresses in the sitemap are complete ones.
export const SITE_ORIGIN = "https://sqrtx.co";

// How many entries go into one sitemap file (the most the API gives in one page). A search engine takes at most 50,000 addresses per
// file, and an entry adds at most four (a business has its page, Contact, About and Services), so 10,000 stays well under.
export const SITEMAP_ENTRIES_PER_FILE = 10000;

// What GET /sitemap returns: every business, product and service the public can see, with the address of its business and what the
// business offers (the pages it has follow from that: see app/sitemap.ts).
export interface SitemapPage {
  items: { kind: "business" | "product" | "service"; id: string; name: string; slug: string; provides: "products" | "services" | "both"; updated_at: string }[];
  total: number;
}

// One page of that list, kept for an hour: a new product reaches the sitemap within the hour, which is all a crawler needs.
export const getSitemapPage = async (page: number) =>
  (await getJson<SitemapPage>(`/sitemap?page=${page}&limit=${SITEMAP_ENTRIES_PER_FILE}`, 3600)) ?? { items: [], total: 0 };

// How many sitemap files there are (at least one: the fixed pages of the site are in it).
export async function getSitemapCount() {
  const { total } = await getSitemapPage(1);
  return Math.max(1, Math.ceil(total / SITEMAP_ENTRIES_PER_FILE));
}

// The plans and their prices (GET /billing/plans, public): the pricing page shows them. The prices are set in the API, never here.
// Kept for an hour: they change rarely, and the pricing page is what a payment provider's reviewers and every visitor reads.
export const getPublicPlans = cache(async () => {
  const plans = await getJson<BillingPlans>("/billing/plans", 3600);
  if (!plans) throw new Error("The API has no plans (GET /billing/plans answered 404)");
  return plans;
});
