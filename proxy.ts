import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOCALE, LANG_COOKIE, parseAddress, visitorLanguage } from "@/lib/i18n";

// Every page lives under app/[lang] (see lib/i18n.ts for why and how the language is chosen). The browser never sees that first part, except on
// a business's pages in a language other than English (sqrtx.co/sr/vega): this file points each request at the right copy of the page.
//  - A business's page, no language in the address: the English copy, whatever the visitor's browser says (the CDN keeps one copy per address).
//  - A business's page with /sr/ in the address: the Serbian copy, as it is.
//  - Any other page: the copy in the visitor's language (the saved choice, else the browser's, else English).
//  - Addresses that put a language where it doesn't belong (/en/vega, /sr/about) go to the address without it.
// What a business's pages tell the BROWSER. Next's own header, "s-maxage=300, stale-while-revalidate=31535700", has no max-age, so Chrome and Safari kept the page
// as already-stale and, because of the year-long stale-while-revalidate, showed that old copy first and only fetched the new one behind the scenes: an edit made
// elsewhere (another device) was seen on the SECOND visit. "max-age=0" makes the browser ask again each time (it is a cheap hit at Cloudflare), and the CDN still keeps
// the page for 5 minutes (s-maxage) until an owner's save purges it. Next leaves a Cache-Control that is already set alone.
const BUSINESS_CACHE_CONTROL = "public, max-age=0, s-maxage=300";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const { lang, business, rest } = parseAddress(pathname);

  if (lang) {
    if (business && lang !== DEFAULT_LOCALE) {
      const response = NextResponse.next();
      response.headers.set("Cache-Control", BUSINESS_CACHE_CONTROL);
      return response;
    }
    const url = request.nextUrl.clone();
    url.pathname = rest;
    return NextResponse.redirect(url, lang === DEFAULT_LOCALE ? 308 : 307);
  }

  const target = business ? DEFAULT_LOCALE : visitorLanguage(request.cookies.get(LANG_COOKIE)?.value, request.headers.get("accept-language"));
  const url = request.nextUrl.clone();
  url.pathname = `/${target}${pathname === "/" ? "" : pathname}`;
  url.search = search;
  const response = NextResponse.rewrite(url);
  // The same address answers in different languages (not on a business's pages, which are always English here).
  if (!business) response.headers.set("Vary", "Cookie, Accept-Language");
  else response.headers.set("Cache-Control", BUSINESS_CACHE_CONTROL);
  return response;
}

export const config = {
  // Not the framework's files, not files with an extension (pictures, scripts, robots.txt, the sitemap files).
  matcher: ["/((?!_next/|api/|.*\\..*).*)"],
};

