"use client";

import { useEffect, useId, useRef, useState } from "react";
import { FieldShell } from "@/app/[lang]/components/field";
import { useCommonText } from "@/app/[lang]/components/lang-context";
import { POPUP_BELOW_LINE, POPUP_NOTE, POPUP_PANEL, POPUP_ROW, POPUP_ROW_ON } from "@/app/[lang]/components/popup";
import {
  cityLabel,
  getMyPlace,
  getServedCitySuggestions,
  MAX_SERVED_CITIES,
  searchCities,
  type MyPlace,
  type ServedCity,
  type ServedCitySuggestions,
} from "@/lib/cities";
import { fill } from "@/lib/i18n";
import { usStateCode } from "@/lib/us-states";

// "Other cities you serve": the exact cities (of the business's country, from the API's list with coordinates) where this service is done, besides the business's own city, which always
// counts and is shown first, fixed. Type to search the list; with nothing typed the box offers the cities the owner used on their other services (the way the category box
// offers the categories they used). A picked city is a chip with a cross. Visitors who choose one of these cities in the location picker find this service there.
// `prefill`: for a NEW service the box starts with the cities of the owner's most recent service (once, if nothing has been picked yet).
// Until the business's place is known it shows the box switched off.
export default function ServedCitiesField({
  value,
  onChange,
  prefill,
}: {
  value: ServedCity[];
  onChange: (cities: ServedCity[]) => void;
  prefill: boolean;
}) {
  const t = useCommonText().serviceFields;
  const id = useId();
  const listId = `${id}-list`;
  const [place, setPlace] = useState<MyPlace | null>(null);
  const [suggestions, setSuggestions] = useState<ServedCitySuggestions>({ used: [], last: [] });
  const [ready, setReady] = useState(false); // the business's place and the owner's cities have been asked for
  const [query, setQuery] = useState("");
  const [answer, setAnswer] = useState<{ typed: string; cities: ServedCity[] } | null>(null); // the newest answer, with the text it is for
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const prefilled = useRef(false);
  const latest = useRef(0); // which search is the newest: an older answer that arrives late is dropped

  // The place and the owner's cities, once. Failing to get them leaves the box out: the rest of the form works without it.
  useEffect(() => {
    let cancelled = false;
    Promise.all([getMyPlace(), getServedCitySuggestions().catch(() => ({ used: [], last: [] }) as ServedCitySuggestions)])
      .then(([myPlace, mine]) => {
        if (cancelled) return;
        setPlace(myPlace);
        setSuggestions(mine);
        setReady(true);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // A new service starts with the cities of the owner's latest one, once, and only if the owner has not picked any meanwhile.
  useEffect(() => {
    if (!ready || !prefill || prefilled.current) return;
    prefilled.current = true;
    if (value.length === 0 && suggestions.last.length > 0) onChange(suggestions.last);
  }, [ready, prefill, suggestions, value.length, onChange]);

  // Searching: after a short pause in typing (not on every key), from two letters.
  useEffect(() => {
    const typed = query.trim();
    const mine = ++latest.current;
    if (typed.length < 2 || !place) return;
    const timer = setTimeout(() => {
      searchCities(typed, place.countryCode).then(
        (cities) => {
          if (latest.current === mine) setAnswer({ typed, cities });
        },
        () => {
          if (latest.current === mine) setAnswer({ typed, cities: [] });
        },
      );
    }, 200);
    return () => clearTimeout(timer);
  }, [query, place]);

  // Until the business's place is known the box is already there, switched off (so the form doesn't grow when it arrives).
  if (!ready || !place) {
    return (
      <FieldShell id={id} label={t.cities} invalid={false} hint={"\u00a0"}>
        <input id={id} name="servedCities" type="text" value="" readOnly disabled aria-busy placeholder={t.citiesPlaceholder} className="h-4.75 min-w-0 flex-1 bg-transparent outline-none placeholder:text-[14px] placeholder:text-[#9ca3af]" />
      </FieldShell>
    );
  }

  const picked = new Set(value.map((c) => c.id));
  const isUs = place.countryCode === "US";
  const ownLabel = isUs && place.state ? `${place.city}, ${usStateCode(place.state)}` : place.city;
  // The business's own city is already there: it is not offered again.
  const isOwn = (c: ServedCity) =>
    c.name.toLowerCase() === place.city.trim().toLowerCase() && (!isUs || !place.state || usStateCode(place.state) === c.state_code);
  const typing = query.trim().length >= 2;
  const found = answer && answer.typed === query.trim() ? answer.cities : null; // null while the answer for what is typed is not here
  const rows = (typing ? (found ?? []) : suggestions.used).filter((c) => !picked.has(c.id) && !isOwn(c)).slice(0, 10);
  const full = value.length >= MAX_SERVED_CITIES;

  function add(city: ServedCity) {
    onChange([...value, city]);
    setQuery("");
    setActive(-1);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") setOpen(false);
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      if (rows.length === 0) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((a) => (a < 0 ? (step === 1 ? 0 : rows.length - 1) : (a + step + rows.length) % rows.length));
    } else if (e.key === "Enter") {
      e.preventDefault(); // never submits the service form from here
      if (open && active >= 0 && rows[active]) add(rows[active]);
    }
  }

  const chip = "flex items-center gap-1 border py-1 pr-1 pl-2.5 text-[14px]";
  return (
    <FieldShell
      id={id}
      label={t.cities}
      invalid={false}
      hint={fill(t.citiesHint, { city: ownLabel })}
      dropdown={
        open &&
        !full &&
        (rows.length > 0 || typing) && (
          <ul id={listId} role="listbox" className={`absolute ${POPUP_BELOW_LINE} z-10 max-h-64 w-full overflow-y-auto overscroll-contain ${POPUP_PANEL}`}>
            {rows.length === 0 && (
              <li aria-hidden className={POPUP_NOTE}>
                {found === null ? t.citiesSearching : t.citiesNone}
              </li>
            )}
            {rows.map((city, i) => (
              <li
                key={city.id}
                id={`${id}-option-${i}`}
                role="option"
                aria-selected={false}
                // mouse down (not click) so the box keeps focus and doesn't close before the pick registers
                onMouseDown={(e) => {
                  e.preventDefault();
                  add(city);
                }}
                className={`${POPUP_ROW} ${i === active ? POPUP_ROW_ON : ""}`}
              >
                <span className="min-w-0 truncate">{cityLabel(city)}</span>
              </li>
            ))}
          </ul>
        )
      }
      below={
        <ul className="flex flex-wrap gap-2 pt-1.5" aria-label={t.cities}>
          {/* The business's own city: always included, not removable. */}
          <li className={`${chip} border-[#b8b8b8] pr-2.5 text-[#636363]`}>
            {ownLabel} · {t.citiesOwn}
          </li>
          {value.map((city) => (
            <li key={city.id} className={`${chip} border-black`}>
              {cityLabel(city)}
              <button
                type="button"
                aria-label={fill(t.citiesRemove, { city: cityLabel(city) })}
                onClick={() => onChange(value.filter((c) => c.id !== city.id))}
                className="flex size-6 cursor-pointer items-center justify-center hover:bg-[#f3f4f6]"
              >
                <svg aria-hidden viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M5 5l10 10M15 5L5 15" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      }
    >
      <input
        id={id}
        name="servedCities"
        type="text"
        role="combobox"
        autoComplete="off"
        placeholder={full ? "" : t.citiesPlaceholder}
        disabled={full}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 && rows[active] ? `${id}-option-${active}` : undefined}
        maxLength={60}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={handleKeyDown}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setQuery("");
        }}
        className="h-4.75 min-w-0 flex-1 bg-transparent outline-none placeholder:text-[14px] placeholder:text-[#9ca3af]"
      />
    </FieldShell>
  );
}
