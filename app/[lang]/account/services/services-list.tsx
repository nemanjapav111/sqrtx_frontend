"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import CategoryFilter from "@/app/[lang]/[slug]/category-filter";
import BigLogo from "@/app/[lang]/components/big-logo";
import { useCommonText, useLang } from "@/app/[lang]/components/lang-context";
import type { Dictionary } from "@/app/[lang]/dictionaries/en";
import PendingOverlay from "@/app/[lang]/components/pending-overlay";
import PlaceholderPicture from "@/app/[lang]/components/placeholder-picture";
import { fill, plural } from "@/lib/i18n";
import { recall, remember } from "@/lib/memory-cache";
import { getOnboardingState, pathForStep } from "@/lib/onboarding";
import { formatServicePrice } from "@/lib/price";
import { getMyServicesPage, type MyService } from "@/lib/services";
import { useMyCurrency } from "@/lib/my-currency";
import { useRequireSession } from "@/lib/use-session";
import ArrowIcon from "../../register/arrow-icon";

// `key`: the search and category these services are for (see listKey), so a count left over from the LAST search is never taken for this one's.
type Ready = { status: "ready"; key: string; items: MyService[]; total: number; page: number; categories: string[] };
type Load = { status: "loading" } | { status: "error" } | Ready;

// The first page of a search, as it was last time (see lib/memory-cache.ts): coming back from an edit page shows the list at
// once and asks the API again behind the scenes, instead of dimming it under "Loading". Cleared by anything that saves or
// deletes a service (service-edit-form.tsx).
const SERVICES_LIST_CACHE = "owner:services-list:"; // forgetOwnerServices() in lib/memory-cache.ts clears everything under "owner:service"
const listKey = (q: string, category: string) => `${SERVICES_LIST_CACHE}${q}|${category}`;

// What was searched and chosen is kept for this browser tab, so coming back from an edit page lands on the same list
// (the services loaded with "Show more" are not kept: the list starts again from the first page).
const FILTER_KEY = "sqrtx:my-services-filter";
const SEARCH_DELAY_MS = 300;
// The search box is only worth its space for a longer list: from this many services on (or while a search or category is in use).
const SEARCH_FROM = 6;

// The title with the number of services under it. While the number is not known (loading, or a new search just asked for) a grey bar of the same
// height stands in, so nothing moves when it arrives.
function Title({ title, count }: { title: string; count: string | null }) {
  return (
    <>
      <h1 className="pt-9.5 pb-2 text-[26px] leading-[1.2] font-bold md:pt-6">{title}</h1>
      <div className="flex h-6 items-center pb-0 text-[#636363]">
        {count === null ? <div aria-hidden className="breathe h-3.5 w-20 rounded-sm bg-[#e5e7eb]" /> : <p role="status">{count}</p>}
      </div>
      <div className="pb-10 md:pb-6" />
    </>
  );
}

function readFilter(): { q: string; category: string } {
  try {
    const saved = JSON.parse(sessionStorage.getItem(FILTER_KEY) ?? "null") as { q?: string; category?: string } | null;
    return { q: saved?.q ?? "", category: saved?.category ?? "" };
  } catch {
    return { q: "", category: "" }; // no storage (private window): the list just starts unfiltered
  }
}
const subscribeToNothing = () => () => {};

// Grey rows standing in for the services while they load: the same shape as a real row (a box with a small picture and two lines of
// text), breathing (see `breathe` in globals.css).
function SkeletonRows() {
  return (
    <>
      {[0, 1, 2].map((n) => (
        <li key={n} aria-hidden className="breathe flex items-center gap-4 border border-[#b8b8b8] p-2">
          <div className="size-16 shrink-0 bg-[#e5e7eb]" />
          <div className="flex flex-col gap-2">
            <div className="h-4 w-40 rounded-sm bg-[#e5e7eb]" />
            <div className="h-3.5 w-28 rounded-sm bg-[#e5e7eb]" />
          </div>
        </li>
      ))}
    </>
  );
}

// The owner's list of their services (all of them, also the ones the public can't see), each leading to its edit page.
// Built for hundreds of services: a search box (name or category), a category filter and "Show more" (20 at a time), all
// done by the API, so the list never loads more than a page. No design for this page: it follows the account pages, and
// its wording is placeholder. The page is shown at once while the services load, with grey rows that breathe where they will be
// (no spinner, no dimming, however long it takes); only a failure dims it and says so (PendingOverlay, with "Try again").
export default function ServicesList({ text }: { text: Dictionary["account"]["services"]["list"] }) {
  // The remembered search only exists in the browser. Reading it while the page is built on the server would give a
  // different first picture than the browser's (a warning, and a flash of the wrong search text), so the list itself
  // is only drawn in the browser. What is on screen before that (the page's first HTML, from the first moment) is its loading
  // state in the same sizes: the title, the "Add service" button and the search box, then grey placeholders for the filter, the number of services and the rows.
  // The real page replaces it as soon as the browser's code has run.
  const inBrowser = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  if (!inBrowser) {
    return (
      <>
        <BigLogo />
        <Title title={text.title} count={null} />
        <div className="flex w-full max-w-135 flex-col">
          <div className="flex w-full flex-col gap-5 px-5 pb-10 md:pb-6">
            {/* "Add service" is there from the first moment (it already leads to its page), then the grey placeholders for the filter and
                the rows. The search box is not: it only shows for a longer list, which is not known yet. */}
            <Link
              href="/account/services/new"
              className="flex h-12 w-full items-center justify-center bg-black text-[15px] font-bold text-white"
            >
              {text.add}
            </Link>
            <div aria-hidden className="flex h-12 items-center justify-between gap-3">
              <div className="flex items-center gap-2 pr-2">
                <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="#1e1e1e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m6 9 6 6 6-6" />
                </svg>
                <div className="breathe h-3 w-24 rounded-sm bg-[#e5e7eb]" />
              </div>
            </div>
            <ul className="flex flex-col gap-3">
              <SkeletonRows />
            </ul>
          </div>
        </div>
      </>
    );
  }
  return <ServicesListInBrowser text={text} />;
}

function ServicesListInBrowser({ text }: { text: Dictionary["account"]["services"]["list"] }) {
  const router = useRouter();
  const lang = useLang();
  const common = useCommonText();
  const session = useRequireSession();
  const currency = useMyCurrency(session === "signed-in");
  const [attempt, setAttempt] = useState(0); // "Try again" runs the loading again
  const [initial] = useState(readFilter);
  const [load, setLoad] = useState<Load>(() => recall<Ready>(listKey(initial.q, initial.category)) ?? { status: "loading" });
  const [typed, setTyped] = useState(initial.q); // what is in the search box
  const [search, setSearch] = useState(initial.q); // what is searched: `typed`, a moment after the typing stopped
  const [category, setCategory] = useState(initial.category);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(typed.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  useEffect(() => {
    try {
      sessionStorage.setItem(FILTER_KEY, JSON.stringify({ q: search, category }));
    } catch {
      // ignored: only a convenience
    }
  }, [search, category]);

  // The first page for the current search and category. A newer search makes an older answer obsolete (cancelled).
  useEffect(() => {
    if (session !== "signed-in") return;
    let cancelled = false;
    (async () => {
      try {
        // Asked for at the same time as the registration check, not after it (see service-edit-step.tsx).
        const data = getMyServicesPage({ q: search, category, page: 1 });
        data.catch(() => undefined);
        const state = await getOnboardingState();
        if (state.step !== "done") {
          if (!cancelled) router.replace(pathForStep(state.step)); // registration is not finished (not if they have left this page meanwhile)
          return;
        }
        const result = await data;
        const ready: Ready = { status: "ready", key: listKey(search, category), items: result.items, total: result.total, page: 1, categories: result.categories };
        remember(listKey(search, category), ready); // even if the visitor has already left: an answer that arrived is true
        if (cancelled) return;
        // The category that was remembered may be gone (its last service was deleted): then show all.
        if (category && !result.categories.some((c) => c.toLowerCase() === category.toLowerCase())) return setCategory("");
        setMoreError(false);
        setLoad(ready);
      } catch {
        // With a list already on screen (from the last visit) a failed check is not worth an error box: it stays.
        if (!cancelled) setLoad((now) => (now.status === "ready" ? now : { status: "error" }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session, search, category, attempt, router]);

  async function showMore() {
    if (load.status !== "ready" || loadingMore) return;
    setLoadingMore(true);
    setMoreError(false);
    try {
      const result = await getMyServicesPage({ q: search, category, page: load.page + 1 });
      setLoad((now) =>
        now.status === "ready"
          ? { ...now, items: [...now.items, ...result.items.filter((p) => !now.items.some((have) => have.id === p.id))], total: result.total, page: load.page + 1 }
          : now,
      );
    } catch {
      setMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  }

  const pending = load.status === "ready" ? undefined : load.status;
  const loading = pending === "loading";
  const failed = pending === "error";
  const items = load.status === "ready" ? load.items : [];
  const total = load.status === "ready" ? load.total : 0;
  const filtering = search !== "" || category !== "";
  // Whether the number of services is not known yet: while the page loads, and again from the moment a new search or category is
  // asked for until its answer arrives (the list stays as it was meanwhile, but its number would be the old search's).
  // Whether the list ON SCREEN is a filtered one. The empty message follows this, not `filtering`: after the search box is cleared the old
  // (empty) result stays until the new answer arrives, and the message must not already say "You haven't added any services yet" over it.
  const shownFiltered = load.status === "ready" && load.key !== listKey("", "");
  const counting = load.status !== "ready" || load.key !== listKey(search, category) || typed.trim() !== search;
  // The search box shows once the list is long enough, and stays while a search or category is in use or an answer is on its way (so it never
  // disappears under the cursor while the box is being cleared).
  const showSearch = load.status === "ready" && (counting || filtering || typed !== "" || total >= SEARCH_FROM);
  const options = useMemo(
    () => [{ value: "", text: text.all }, ...(load.status === "ready" ? load.categories : []).map((c) => ({ value: c, text: c }))],
    [load, text.all],
  );

  return (
    <>
      <BigLogo />
      <Title title={text.title} count={counting ? null : filtering ? fill(text.found, { n: total }) : fill(plural(lang, total, text.count), { n: total })} />

      <div className="relative flex w-full max-w-135 flex-col">
        <div
          inert={!!pending}
          className={`flex w-full flex-col gap-5 px-5 pb-10 transition-opacity duration-200 md:pb-6 ${failed ? "opacity-40" : ""}`}
        >
          <Link
            href="/account/services/new"
            className="flex h-12 w-full items-center justify-center bg-black text-[15px] font-bold text-white"
          >
            {text.add}
          </Link>

          {showSearch && (
            <input
              type="search"
              aria-label={text.searchAria}
              placeholder={text.search}
              autoComplete="off"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              className="h-11 w-full border border-black px-2 text-[16px] outline-none placeholder:text-[#6b6b6b] focus:shadow-[0_0_0_1px_black]"
            />
          )}
          <div className="flex items-center justify-between gap-3">
            <CategoryFilter value={category} options={options} onChange={setCategory} spacing="" />
          </div>

          {load.status === "ready" && items.length === 0 && (
            <p className="text-[14px] text-[#636363]">
              {shownFiltered ? text.noMatch : text.none}
            </p>
          )}

          <ul className="flex flex-col gap-3">
            {loading && <SkeletonRows />}
            {items.map((service, index) => {
              const image = [...service.images].sort((a, b) => a.sort_order - b.sort_order)[0];
              return (
                <li key={service.id}>
                  <Link
                    href={`/account/services/${service.id}`}
                    className="flex items-center gap-4 border border-[#b8b8b8] p-2 hover:bg-[#4b5563]/10"
                  >
                    <div className="size-16 shrink-0 bg-[#f9f9f9]">
                      {image && (
                        // The same picture as the public page's cards: a blurred preview while it loads, none for one already
                        // seen, and decoded before it is painted (see placeholder-picture.tsx). The rows in view load at once (a
                        // lazy one is only started after the row has been laid out, a moment in which a picture that is already
                        // in the browser's cache would still show an empty box); the rest wait until they come near.
                        <PlaceholderPicture
                          avif={(image.urls.thumb ?? image.urls.detail).avif}
                          webp={(image.urls.thumb ?? image.urls.detail).webp}
                          alt={service.service_name}
                          placeholder={image.placeholder}
                          loading={index < 8 ? "eager" : "lazy"}
                          className="size-full"
                          imgClassName="size-full object-cover"
                        />
                      )}
                    </div>
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="text-[16px] leading-tight font-semibold wrap-break-word">
                        {service.service_name}
                        {service.is_active === false && (
                          <span className="ml-2 inline-block border border-red-600 px-1.5 align-middle text-[11px] leading-5 font-bold text-red-600 uppercase">{text.hiddenBadge}</span>
                        )}
                      </span>
                      <span className="text-[14px] text-[#4b5563]">
                        {service.category} · {formatServicePrice(service.price, service.price_type, currency, common.price)}
                      </span>
                    </div>
                    <ArrowIcon className="mr-2 ml-auto h-3 w-3.5 shrink-0" />
                  </Link>
                </li>
              );
            })}
          </ul>

          {load.status === "ready" && items.length < total && (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={showMore}
                disabled={loadingMore}
                className="flex h-11 w-full cursor-pointer items-center justify-center border-2 border-black bg-white text-[14px] font-bold disabled:cursor-wait disabled:opacity-60"
              >
                {loadingMore ? text.loading : fill(text.showMore, { n: total - items.length })}
              </button>
              {moreError && (
                <p role="alert" className="text-[14px] text-red-600">
                  {common.genericError}
                </p>
              )}
            </div>
          )}
        </div>

        {failed && (
          <PendingOverlay
            state="error"
            onRetry={() => {
              setLoad({ status: "loading" });
              setAttempt((n) => n + 1);
            }}
          />
        )}
      </div>
    </>
  );
}
