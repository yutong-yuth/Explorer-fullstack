export const GUEST_FAVORITES_KEY = "explore-guest-favorites";
export const GUEST_FAVORITES_UPDATED_EVENT = "explore-guest-favorites-updated";

export function getGuestFavoriteSlugs() {
  const saved = localStorage.getItem(GUEST_FAVORITES_KEY);
  if (!saved) return [];

  const parsed: unknown = JSON.parse(saved);
  if (!Array.isArray(parsed) || !parsed.every((slug) => typeof slug === "string")) {
    throw new Error("Saved favorites are in an invalid format.");
  }

  return [...new Set(parsed)];
}

export function setGuestFavoriteSlugs(slugs: string[]) {
  localStorage.setItem(GUEST_FAVORITES_KEY, JSON.stringify([...new Set(slugs)]));
  window.dispatchEvent(new Event(GUEST_FAVORITES_UPDATED_EVENT));
}
