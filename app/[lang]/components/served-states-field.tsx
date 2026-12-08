"use client";

import { useEffect, useId, useState } from "react";
import { FieldShell } from "@/app/[lang]/components/field";
import { useCommonText } from "@/app/[lang]/components/lang-context";
import { getMyPlace } from "@/lib/cities";
import { fill } from "@/lib/i18n";
import { US_STATE_LIST } from "@/lib/us-states";

// "Whole states you serve": for a US business that covers entire states (a builder that delivers across Texas). A picked state is a chip with a cross; every city of it
// finds this service in the location picker. Hidden for a business outside the United States (and until its place is known).
export default function ServedStatesField({ value, onChange }: { value: string[]; onChange: (codes: string[]) => void }) {
  const t = useCommonText().serviceFields;
  const id = useId();
  const [isUs, setIsUs] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getMyPlace()
      .then((place) => {
        if (!cancelled) setIsUs(place?.countryCode === "US");
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  if (!isUs) return null;
  const nameOf = (code: string) => US_STATE_LIST.find((s) => s.code === code)?.name ?? code;
  const chip = "flex items-center gap-1 border border-black py-1 pr-1 pl-2.5 text-[14px]";
  return (
    <FieldShell
      id={id}
      label={t.states}
      invalid={false}
      hint={t.statesHint}
      below={
        value.length > 0 && (
          <ul className="flex flex-wrap gap-2 pt-1.5" aria-label={t.states}>
            {value.map((code) => (
              <li key={code} className={chip}>
                {nameOf(code)}
                <button
                  type="button"
                  aria-label={fill(t.statesRemove, { state: nameOf(code) })}
                  onClick={() => onChange(value.filter((c) => c !== code))}
                  className="flex size-6 cursor-pointer items-center justify-center hover:bg-[#f3f4f6]"
                >
                  <svg aria-hidden viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M5 5l10 10M15 5L5 15" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        )
      }
    >
      <select
        id={id}
        name="servedStates"
        value=""
        onChange={(e) => {
          const code = e.target.value;
          if (code && !value.includes(code)) onChange([...value, code]);
        }}
        className="h-4.75 min-w-0 flex-1 cursor-pointer bg-transparent text-[14px] text-[#9ca3af] outline-none"
      >
        <option value="">{t.statesPlaceholder}</option>
        {US_STATE_LIST.filter((s) => !value.includes(s.code)).map((s) => (
          <option key={s.code} value={s.code} className="text-black">
            {s.name}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}
