import { LOGO_ROW_FIT_CLASS, LOGO_ROW_MAX_HEIGHT, LOGO_ROW_MAX_WIDTH, logoDisplaySize, logoFillSize } from "@/lib/logo";
import PlaceholderPicture from "@/app/[lang]/components/placeholder-picture";
import type { PublicBusiness } from "@/lib/public-site";
import type { Locale } from "@/lib/i18n";
import ArrowIcon from "@/app/[lang]/register/arrow-icon";
import BackToSqrtxLink from "./back-to-sqrtx-link";
import HeaderLinks from "./header-links";
import HeaderSearch, { HeaderSearchLine } from "./header-search";
import { tabPath } from "./tabs";
import VisitorIcon from "./visitor-icon";

// The top bar, in the three sizes of the designs. It stays at the top while the page scrolls.
//  - Phone (under 768px, Figma 2063:8870): logo row (69px), then the search line. The pages are in the bottom bar.
//  - Tablet (768px up, Figma 2022:236): logo row, then a row of page links, then the search line (centered, 390px).
//  - Desktop (1120px up, Figma 1424:453): one row (69px): logo and name, the page links and a search box in the middle, and
//    "← sqrtx" and the account icon at the right. 1120px is where the bar still fits with a scrollbar:
//    303 (logo + name) + 534 (links + search) + 196 (right side).
// The logo is never cropped: it is fitted inside 110 x 68 (the API stores it at twice the size, see lib/logo.ts), the
// same way the registration page's own logo preview is, and against the left edge of the screen like the designs. Its
// OWN box only reserves the 68px height (so the bar's height never depends on what shape the logo is, see below): not
// a fixed 110px width too, or a narrow logo would leave a big gap before the name that a wide logo would not, making
// the space between the logo and the name look different from one business to the next (found by the owner,
// 2026-09-29). The name keeps its place either way: gap-3.25 is between the logo's own actual edge and the name now,
// not the edge of an oversized box some logos never reach.
// New look 2026-10-08 (owner's choice from a mock-up): the line under the bar is the light grey of the page's rows (#e5e7eb), the name is semibold and
// the kind of business medium grey (the same as the small labels of the Contact page); the links and the search have their own notes in
// header-links.tsx and header-search.tsx, the bottom bar in business-footer.tsx.
// The account icon is a picture for visitors (they can't have accounts yet) and a link to the account page for someone
// who is logged in (see visitor-icon.tsx).
export default function BusinessHeader({ business, slug, lang, categoryName, backLabel }: { business: PublicBusiness; slug: string; lang: Locale; categoryName: string | null; backLabel: string }) {
  const { logo, provides } = business;
  const logoSize = logo ? logoDisplaySize(logo.width, logo.height, LOGO_ROW_MAX_WIDTH, LOGO_ROW_MAX_HEIGHT) : null;
  // Phone and tablet (2026-10-10, the owner, to try): every logo is 68px high, the whole bar (up to 130px wide: a logo wider than about 1.9 : 1 is 130px wide and lower), and touches the window's left edge; desktop keeps the 100 x 58 with air.
  const logoFull = logo ? logoFillSize(logo.width, logo.height) : null;
  const logoVars =
    logoSize && logoFull
      ? ({ "--lw": `${logoFull.width}px`, "--lh": `${logoFull.height}px`, "--dw": `${logoSize.width}px`, "--dh": `${logoSize.height}px` } as React.CSSProperties)
      : undefined;
  return (
    <header data-site-header className="sticky top-0 z-30 bg-white">
      {/* The line under the bar goes across the window. What is in the bar goes across it too on a phone and a tablet (the logo and the name at
          the window's left edge, the account icon at its right, as in the designs); on desktop it sits in the same 1190px box as the products'
          rows (30px at its sides), so the logo lines up with the first column and the account icon with the last; only "← sqrtx" stays in the corner. The bar is 69px high (68 and the line), the same as the sqrtx bar (home/home-header.tsx). */}
      <div className="relative border-b border-[#e5e7eb]">
      {/* Desktop only: the way back to sqrtx (a bare arrow, like the one on a product's page), in the window's far left corner (on phone and tablet it is in the pages' bar). It is not part of
          the 1190px box below, so on a window narrower than 1320px that box starts further in (pl-24), clear of this link. */}
      <BackToSqrtxLink ariaLabel={backLabel} className="absolute top-0 left-0 hidden h-17 items-center px-4.75 text-black min-[1120px]:flex">
        <ArrowIcon className="h-4 w-4.5 shrink-0 rotate-180" strokeWidth={1.6} />
      </BackToSqrtxLink>
      <div className="keep-width">
      <div className="mx-auto flex w-full items-center min-[1120px]:max-w-297.5 min-[1120px]:px-7.5 min-[1120px]:max-[1319px]:pl-24">
        <div className="flex min-w-0 flex-1 items-center gap-3.25 min-[1120px]:w-75.75 min-[1120px]:flex-none">
          {/* 5px of air above and below the logo (it is at most 58px high in the 68px bar) and, on phone and tablet, 5px from the window's edge (the same air as above and below it); on desktop the box around the bar already lines it up with the first column. */}
          <div className="flex h-17 shrink-0 items-center justify-start">
            {/* A grey block shows until the logo has loaded, which needs its size (from the API). */}
            {logo && logoSize && (
              <PlaceholderPicture
                avif={logo.avif}
                webp={logo.webp}
                alt={`${business.company_name} logo`}
                placeholder={logo.placeholder}
                instant // in the bar of every page of the business, seen first: not hidden until the scripts have run (placeholder-picture.tsx)
                className="h-(--lh) w-(--lw) shrink-0 min-[1120px]:h-(--dh) min-[1120px]:w-(--dw)"
                style={logoVars}
              />
            )}
            {logo && !logoSize && (
              <picture className="contents">
                <source srcSet={logo.avif} type="image/avif" />
                <img
                  src={logo.webp}
                  alt={`${business.company_name} logo`}
                  className={LOGO_ROW_FIT_CLASS}
                />
              </picture>
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-2.5 py-2 min-[1120px]:w-45 min-[1120px]:flex-none">
            {/* line-clamp: a long name or category is cut with "…" (the whole text is the tooltip) instead of growing the
                bar, which stays on screen while the page scrolls: at most 2 x 19px + 10px + 16px, inside the 68px row. */}
            {/* Not an h1: the page's own h1 is in the page (the business name on its opening, services, about and contact pages, the item's name on an item's page), so there is only ever one. */}
            <p title={business.company_name} className="line-clamp-2 tracking-[-0.022em] text-[16px] leading-[1.2] font-semibold wrap-break-word">
              {business.company_name}
            </p>
            {categoryName && (
              <p title={categoryName} className="line-clamp-1 text-[13px] leading-[1.2] font-medium text-[#8f8f8f] wrap-break-word">
                {categoryName}
              </p>
            )}
          </div>
        </div>

        {/* Desktop only: the page links and the search box, centered between the logo and the right side. */}
        <div className="hidden min-w-0 flex-1 items-center justify-center gap-6 min-[1280px]:gap-10 min-[1120px]:flex">
          <HeaderLinks slug={slug} provides={provides} variant="desktop" />
          <HeaderSearch variant="desktop" servicesPath={tabPath(slug, provides, "services", lang)} />
        </div>

        <div className="flex shrink-0 items-center gap-4.5 pr-2.5 min-[1120px]:-mr-1.75 min-[1120px]:pr-0 min-[1120px]:pl-6.25">
          <VisitorIcon businessLink="menu" />
        </div>
      </div>
      </div>
      </div>

      {/* Tablet only: the page links get their own row (54px). */}
      {/* max-[1120px] means "narrower than 1120px" (Tailwind's max-* is exclusive), the mirror of min-[1120px] (1120px and up). */}
      <div className="keep-width hidden md:max-[1120px]:block">
        <HeaderLinks slug={slug} provides={provides} variant="tablet" />
      </div>

      {/* Phone and tablet: the search line (header-search.tsx), except on the Contact and About pages. */}
      <HeaderSearchLine servicesPath={tabPath(slug, provides, "services", lang)} />
    </header>
  );
}
