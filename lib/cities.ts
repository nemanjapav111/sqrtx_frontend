import { apiFetch } from "@/lib/api";
import { getMyProfile } from "@/lib/business-profile";
import { recall, remember } from "@/lib/memory-cache";

// The cities a service serves besides its business's own (the API's `cities`, places of the world with 1,000+ people, see sqrtx/API.md "Served cities"). A business picks
// cities of its own country. The business's own city always counts and is never in the list. The coordinates are for a later "near me" search with a radius; nothing here uses them.
export interface ServedCity {
  id: number;
  name: string;
  country_code: string;
  state_code: string | null; // the United States only
  state_name: string | null;
  lat: number;
  lng: number;
}

// The API's limit of cities on one service.
export const MAX_SERVED_CITIES = 50;

/** "Round Rock, TX" in the United States, the plain name elsewhere. */
export const cityLabel = (city: Pick<ServedCity, "name" | "state_code">) => (city.state_code ? `${city.name}, ${city.state_code}` : city.name);

/** Up to 10 cities of a country whose name starts with what was typed (the biggest first); in the US "Austin, TX" narrows it to a state. Needs a signed-in owner. */
export const searchCities = (q: string, country: string) => apiFetch<ServedCity[]>(`/city/search?q=${encodeURIComponent(q)}&country=${encodeURIComponent(country)}`);

/** What the city box offers: `used` are the cities of all the owner's services (the most used first), `last` those of the service added most recently (where a new one starts). */
export interface ServedCitySuggestions {
  used: ServedCity[];
  last: ServedCity[];
}
export const getServedCitySuggestions = () => apiFetch<ServedCitySuggestions>("/service/cities");

/** Where the owner's business is: its own city always counts, and its country is where the served cities are searched. */
export interface MyPlace {
  city: string;
  state: string | null;
  countryCode: string;
}

// Kept in memory like the owner's currency (lib/my-currency.ts); saving the profile forgets it ("owner:profile" starts its name).
const PLACE_KEY = "owner:profile:place";

/** The place of the owner's business, or null when there is no profile (yet) or it can't be read. */
export async function getMyPlace(): Promise<MyPlace | null> {
  const known = recall<MyPlace>(PLACE_KEY);
  if (known) return known;
  const profile = await getMyProfile().catch(() => null);
  if (!profile) return null;
  const place = { city: profile.city, state: profile.state_province, countryCode: profile.country_code };
  remember(PLACE_KEY, place);
  return place;
}
