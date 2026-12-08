// The title, description and canonical address of a business's pages, made from the business's own data so nothing is written by hand per business.
// The sentences are in the dictionaries (business.seo). Search engines cut a long title or description, so both are built to fit.
import type { Metadata, ResolvingMetadata } from "next";
import { businessBase, fill, type Locale } from "@/lib/i18n";
import { SITE_ORIGIN, type PublicBusiness } from "@/lib/public-site";
import { usStateCode } from "@/lib/us-states";

const TITLE_MAX = 60;
const DESCRIPTION_MAX = 155;
const SUFFIX = " | sqrtx";

const length = (text: string) => Array.from(text).length;
const clean = (text: string) => text.replace(/\s+/g, " ").trim();

// Cut at a word, with "…".
function shorten(text: string, max: number): string {
  if (length(text) <= max) return text;
  const cut = Array.from(text).slice(0, max - 1).join("");
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.&–-]+$/, "")}…`;
}

// "Spring Branch, TX" (a US state as its code). "New York, New York" is just "New York", as elsewhere on the site.
export function placeOf(business: Pick<PublicBusiness, "city" | "state_province" | "country_code">): string {
  const city = clean(business.city ?? "");
  const state = clean(business.state_province ?? "");
  const region = !state || state.toLowerCase() === city.toLowerCase() ? "" : business.country_code === "US" ? usStateCode(state) : state;
  return [city, region].filter(Boolean).join(", ");
}

// The names of what the business lists, each once, in the list's own order.
export const itemNames = (names: string[]) => [...new Set(names.map(clean).filter(Boolean))];

// Up to three names, then two, then one; when none of those fits, any single later name that does.
function nameChoices(names: string[]): string[] {
  const top = [3, 2, 1].filter((n) => n <= names.length).map((n) => names.slice(0, n).join(", "));
  return [...new Set([...top, ...names.slice(1)])];
}

// The first of these that fits, else the last one (the business's name is never cut).
const firstFit = (candidates: string[], max: number) => candidates.find((c) => length(c) <= max) ?? candidates[candidates.length - 1];

// A subpage's title: with the place and "sqrtx" if that fits, else without the place.
function pageTitle(withPlace: string, withoutPlace: string, place: string): string {
  const full = place ? withPlace : withoutPlace;
  return firstFit([full + SUFFIX, withoutPlace + SUFFIX, withoutPlace], TITLE_MAX);
}

// The sentences of the "About" text. A line break ends a sentence too (owners often write lines with no full stop).
function sentences(about: string | null): string[] {
  return (about ?? "")
    .split(/\n+|(?<=[.!?])\s+(?=\p{Lu})/u)
    .map(clean)
    .filter(Boolean)
    .map((s) => (/[.!?…]$/.test(s) ? s : `${s}.`));
}

// As many whole sentences of the About text as fit; a first sentence that is too long is cut.
function aboutStart(parts: string[], max: number): string {
  let text = "";
  for (const part of parts) {
    const next = text ? `${text} ${part}` : part;
    if (length(next) > max) break;
    text = next;
  }
  return text || shorten(parts[0] ?? "", max);
}

interface SeoText {
  homeTitle: string;
  homeTitleServices: string;
  homeTitleServicesNoPlace: string;
  servicesInPlace: string;
  offers: string;
  offersNoServices: string;
  offersNoPlace: string;
  seeMore: string;
  aboutTitle: string;
  aboutTitleNoPlace: string;
  aboutDescription: string;
  contactTitle: string;
  contactTitleNoPlace: string;
  contactDescription: string;
  contactDescriptionPhone: string;
  servicesTitle: string;
  servicesTitleNoPlace: string;
}

export type SeoWords = { title: string; description: string };

export function homeSeo(business: PublicBusiness, names: string[], text: SeoText): SeoWords {
  const name = clean(business.company_name);
  const place = placeOf(business);
  const choices = nameChoices(names);

  const titles = [
    ...choices.map((services) => fill(place ? text.homeTitleServices : text.homeTitleServicesNoPlace, { name, services, place }) + SUFFIX),
    ...(place ? [fill(text.homeTitle, { name, place }) + SUFFIX] : []),
    name + SUFFIX,
    name,
  ];
  const title = firstFit(titles, TITLE_MAX);

  const about = sentences(business.about_company);
  let description: string;
  if (about.length > 0) {
    // The first sentence of the About text, then the services and the city, with as many services as leave it whole.
    const first = about[0];
    const tails = place ? choices.map((services) => fill(text.servicesInPlace, { services, place })) : choices.map((s) => `${s}.`);
    // No service fits (or none is listed): the place alone, unless the About text already names the city.
    if (place && !about.join(" ").toLowerCase().includes(clean(business.city).toLowerCase())) tails.push(`${fill(text.homeTitle, { name, place })}.`);
    const tail = tails.find((t) => length(`${first} ${t}`) <= DESCRIPTION_MAX);
    description = tail ? `${aboutStart(about, DESCRIPTION_MAX - length(tail) - 1)} ${tail}` : aboutStart(about, DESCRIPTION_MAX);
  } else {
    const leads = [
      ...(place ? choices.map((services) => fill(text.offers, { name, services, place })) : choices.map((services) => fill(text.offersNoPlace, { name, services }))),
      place ? fill(text.offersNoServices, { name, place }) : `${name}.`,
    ];
    const lead = firstFit(leads, DESCRIPTION_MAX - length(text.seeMore) - 1);
    description = shorten(`${lead} ${text.seeMore}`, DESCRIPTION_MAX);
  }
  return { title, description };
}

export function aboutSeo(business: PublicBusiness, text: SeoText): SeoWords {
  const name = clean(business.company_name);
  const place = placeOf(business);
  const about = sentences(business.about_company);
  return {
    title: pageTitle(fill(text.aboutTitle, { name, place }), fill(text.aboutTitleNoPlace, { name }), place),
    description: about.length > 0 ? aboutStart(about, DESCRIPTION_MAX) : shorten(fill(text.aboutDescription, { name: place ? `${name} (${place})` : name }), DESCRIPTION_MAX),
  };
}

export function contactSeo(business: PublicBusiness, text: SeoText): SeoWords {
  const name = clean(business.company_name);
  const place = placeOf(business);
  const who = place ? `${name} (${place})` : name;
  const phone = clean(business.phone ?? "");
  return {
    title: pageTitle(fill(text.contactTitle, { name, place }), fill(text.contactTitleNoPlace, { name }), place),
    description: shorten(fill(phone ? text.contactDescriptionPhone : text.contactDescription, { name: who, phone }), DESCRIPTION_MAX),
  };
}

export function servicesSeo(business: PublicBusiness, names: string[], text: SeoText): SeoWords {
  const name = clean(business.company_name);
  const place = placeOf(business);
  const choices = nameChoices(names);
  const leads = [
    ...(place ? choices.map((services) => fill(text.offers, { name, services, place })) : choices.map((services) => fill(text.offersNoPlace, { name, services }))),
    place ? fill(text.offersNoServices, { name, place }) : `${name}.`,
  ];
  return {
    title: pageTitle(fill(text.servicesTitle, { name, place }), fill(text.servicesTitleNoPlace, { name }), place),
    description: shorten(`${firstFit(leads, DESCRIPTION_MAX - length(text.seeMore) - 1)} ${text.seeMore}`, DESCRIPTION_MAX),
  };
}

// The complete address of one of a business's pages ("" is its own page).
export const businessPageUrl = (slug: string, lang: Locale, page: "" | "/about" | "/contact" | "/services" = "") =>
  `${SITE_ORIGIN}${businessBase(slug.toLowerCase(), lang)}${page}`;

// `parent`: a page that sets openGraph replaces everything set above it, so the site's share picture (app/[lang]/opengraph-image.png) is carried over.
export async function seoMetadata({ title, description }: SeoWords, url: string, parent: ResolvingMetadata): Promise<Metadata> {
  const images = (await parent).openGraph?.images;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: "sqrtx", type: "website", images },
  };
}
