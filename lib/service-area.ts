import { fill } from "@/lib/i18n";
import { US_STATE_LIST, usStateCode } from "@/lib/us-states";

interface AreaService {
  service_area: string | null;
  served_cities?: { name: string; state_code: string | null }[];
  served_states?: string[];
}

// The "Service area" line of a service's page: the business's own city (always served), the cities the service lists and the whole states it covers ("All of Texas").
// A service with no cities and no states shows no area row (the free text of before is gone: the cities were made from it).
export function serviceAreaText(
  service: AreaService,
  business: { city: string; state_province: string | null; country_code: string },
  allOfState: string, // "All of {state}"
): string | null {
  const cities = service.served_cities ?? [];
  const states = service.served_states ?? [];
  if (cities.length === 0 && states.length === 0) return null; // the old free text is no longer shown: services get cities instead
  const us = business.country_code === "US";
  const own = us && business.state_province ? `${business.city}, ${usStateCode(business.state_province)}` : business.city;
  const parts = [
    ...states.map((code) => fill(allOfState, { state: US_STATE_LIST.find((s) => s.code === code)?.name ?? code })),
    own,
    ...cities.map((c) => (c.state_code ? `${c.name}, ${c.state_code}` : c.name)),
  ];
  return parts.join(" · ");
}
