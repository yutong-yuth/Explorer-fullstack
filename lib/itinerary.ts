/**
 * Keeps a tour's itinerary in step with its duration, and drafts text for new days.
 * Pure functions: safe to use in client components.
 */

export interface ItineraryDay {
  dayNumber: number;
  title: string;
  description: string;
  /** Drafted automatically and not edited yet. Client-only, never saved. */
  suggested?: boolean;
}

export interface ItineraryContext {
  destination: string;
  country: string;
  tourType: string;
}

type Theme = [title: string, description: string];

// {d} = destination, {c} = country. Middle days rotate through these, per tour type.
const THEMES: Record<string, Theme[]> = {
  CULTURAL: [
    ["Old town & landmark temples", "A guided walk through the historic heart of {d}, visiting its best-known temples and monuments and hearing the stories behind them."],
    ["Markets & a cooking class", "Browse a busy local market with your guide, then cook a traditional {c} lunch with a family-run kitchen."],
    ["Museums & heritage sites", "Spend the day among {d}'s museums and heritage sites, with free time in the afternoon to revisit your favourites."],
    ["Village life & local crafts", "Head out to a nearby village to meet artisans at work, try a craft yourself and share a home-cooked meal."],
    ["Sunrise at a sacred site", "An early start to see a sacred site at sunrise before the crowds arrive, followed by a relaxed afternoon."],
    ["Day trip beyond {d}", "Travel to a heritage town outside {d} for a different side of {c}, returning in the evening."],
    ["Free day to explore", "A day at your own pace. Your guide can suggest cafés, galleries and walks, or book optional activities."],
  ],
  ADVENTURE: [
    ["Hike to the viewpoints", "A guided hike through the landscapes around {d}, ending at a viewpoint with sweeping views. Picnic lunch on the trail."],
    ["Kayaking & rivers", "Paddle along rivers and coves near {d} with an expert instructor. Suitable for beginners; all gear provided."],
    ["Cycling the countryside", "Explore back roads, rice fields and small villages by bike, with stops for snacks and photos."],
    ["Caves & canyons", "Venture into caves and canyons with a specialist guide, wading, scrambling and swimming along the way."],
    ["Summit day", "An early start for the biggest climb of the trip, rewarded with panoramic views over {d}."],
    ["Rest & recovery", "An easy day to rest tired legs: a spa visit, a slow lunch or a gentle walk, as you prefer."],
  ],
  BEACH: [
    ["Island hopping", "A boat trip to nearby islands and hidden beaches, with time to swim and a fresh seafood lunch on board."],
    ["Snorkelling the reef", "Snorkel among coral gardens and tropical fish with a marine guide. Equipment provided."],
    ["Beach day at leisure", "A free day on the sand. Optional paddleboarding, massage or a beach-bar sunset."],
    ["Sunset cruise", "A relaxed afternoon followed by a sunset cruise along the coast of {d}, with drinks and snacks."],
    ["Coastal villages", "Visit fishing villages along the coast, see the morning catch come in and taste local specialities."],
  ],
  WILDLIFE: [
    ["Morning game drive", "Head out at first light, when the animals are most active, with an expert naturalist guide."],
    ["National park walk", "A guided walk through the park around {d}, learning to read tracks and spot birds and smaller wildlife."],
    ["Birdwatching & wetlands", "Explore wetlands rich in birdlife, with binoculars and a specialist birding guide."],
    ["Conservation visit", "Meet the team at a local conservation project and learn how they protect the region's wildlife."],
    ["Night safari", "An evening drive to look for nocturnal animals, followed by dinner under the stars."],
  ],
  CITY: [
    ["City highlights on foot", "A walking tour of {d}'s essential sights and neighbourhoods, with plenty of photo stops."],
    ["Street food tour", "Taste your way through {d}'s best street food with a local foodie as your guide."],
    ["Museums & galleries", "A morning at a major museum, then an afternoon in the city's galleries and design districts."],
    ["Neighbourhood life", "Explore quieter neighbourhoods, local cafés and parks, seeing how people really live in {d}."],
    ["Day trip from {d}", "Escape the city for a day trip to a nearby town or natural area, back for dinner."],
    ["Shopping & free time", "Free time for shopping and exploring. Your guide shares their favourite markets and boutiques."],
  ],
  CRUISE: [
    ["Day at sea", "A full day sailing, with time to relax on deck, swim and enjoy meals on board."],
    ["Port stop & shore walk", "Go ashore for a guided walk through a harbour town, returning to the boat by late afternoon."],
    ["Kayaking from the boat", "Kayak into quiet bays and caves straight from the boat, then swim before lunch."],
    ["Sunset sailing", "An easy afternoon followed by a sunset sail and dinner on deck."],
  ],
  FOOD: [
    ["Market morning & cooking class", "Shop for ingredients at a local market, then cook a feast of {c} dishes with a chef."],
    ["Street food evening", "Graze through {d}'s night markets and street stalls with a local food guide."],
    ["Farm to table", "Visit a farm or plantation near {d} to see how local produce is grown, with a tasting lunch."],
    ["Dinner with a local family", "Learn family recipes and share dinner in a local home."],
  ],
  LUXURY: [
    ["Private guided tour", "A private tour of {d}'s highlights with your own guide and driver, at your own pace."],
    ["Spa & wellness", "A morning of spa treatments and relaxation, with the afternoon free."],
    ["Fine dining experience", "An afternoon at leisure followed by a tasting menu at one of {d}'s best restaurants."],
    ["Exclusive excursion", "A special excursion arranged just for your group, such as a sunset boat or a private visit."],
  ],
  FAMILY: [
    ["Hands-on activities", "Family-friendly activities around {d}, from crafts to cooking, designed for all ages."],
    ["Parks & nature", "A day in nature with easy walks, picnics and plenty of space for kids to explore."],
    ["Beach or pool day", "A relaxed day of swimming and games, with time for parents to unwind."],
    ["Animals & wildlife", "Visit a sanctuary or farm to meet local animals and learn how they're cared for."],
  ],
  TREKKING: [
    ["Trek: into the hills", "Set off on the trail from {d}, walking through forests and villages to the first overnight stop."],
    ["Trek: ridges & valleys", "A full day on the trail across ridges and valleys, with packed lunch and big views."],
    ["Acclimatisation day", "A shorter walk to help your body adjust to the altitude, with an afternoon to rest."],
    ["Summit or high pass", "The trek's highlight: an early start to reach the high point of the route."],
    ["Trek: descent", "Walk down through changing landscapes, celebrating with the team in the evening."],
  ],
};

function fill(text: string, ctx: ItineraryContext) {
  const d = ctx.destination.trim() || "the destination";
  const c = ctx.country.trim() || d;
  return text.replaceAll("{d}", d).replaceAll("{c}", c);
}

const DEPARTURE = /depart|farewell|fly home|goodbye|transfer to the airport|leave/i;
const ARRIVAL = /arriv|welcome/i;

function arrivalDay(ctx: ItineraryContext): ItineraryDay {
  return {
    dayNumber: 1,
    title: fill("Arrival in {d}", ctx),
    description: fill(
      "Arrive in {d}, where your guide meets you and takes you to the hotel. Meet the group over a welcome dinner and a short briefing about the days ahead.",
      ctx
    ),
    suggested: true,
  };
}

function departureDay(ctx: ItineraryContext): ItineraryDay {
  return {
    dayNumber: 0,
    title: fill("Farewell {d}", ctx),
    description: fill("Enjoy a final breakfast and some free time, then transfer to the airport for your flight home.", ctx),
    suggested: true,
  };
}

function singleDay(ctx: ItineraryContext): ItineraryDay {
  return {
    dayNumber: 1,
    title: fill("A day in {d}", ctx),
    description: fill(
      "Meet your guide in the morning for a full day exploring the highlights of {d}, with lunch at a local favourite. Return to the meeting point in the late afternoon.",
      ctx
    ),
    suggested: true,
  };
}

/** Draft a middle day, avoiding titles the itinerary already uses. */
function middleDay(ctx: ItineraryContext, usedTitles: Set<string>, seed: number): ItineraryDay {
  const themes = THEMES[ctx.tourType] ?? THEMES.CULTURAL;
  for (let i = 0; i < themes.length; i++) {
    const [title, description] = themes[(seed + i) % themes.length];
    const filled = fill(title, ctx);
    if (!usedTitles.has(filled.toLowerCase())) {
      return { dayNumber: 0, title: filled, description: fill(description, ctx), suggested: true };
    }
  }
  // Every theme used: fall back to a numbered free-exploration day.
  return {
    dayNumber: 0,
    title: fill(`Exploring {d} (part ${seed + 1})`, ctx),
    description: fill("Another day to discover {d} with your guide, with optional activities and free time.", ctx),
    suggested: true,
  };
}

function renumber(days: ItineraryDay[]) {
  return days.map((day, i) => ({ ...day, dayNumber: i + 1 }));
}

/**
 * Resize the itinerary to `target` days.
 *  - Growing: days set aside earlier come back first; then new days are drafted.
 *    New days go before a final departure day, so it stays last.
 *  - Shrinking: days are taken from just before the departure day (or the end)
 *    and returned in `setAside`, so growing again restores them.
 */
export function resizeItinerary(
  days: ItineraryDay[],
  target: number,
  ctx: ItineraryContext,
  setAside: ItineraryDay[] = []
): { days: ItineraryDay[]; setAside: ItineraryDay[] } {
  const want = Math.max(0, Math.min(60, Math.floor(target)));
  let list = [...days];
  let spare = [...setAside];

  if (want === list.length) return { days: renumber(list), setAside: spare };

  if (list.length === 0) {
    if (want === 1) return { days: [singleDay(ctx)], setAside: spare };
    list = [arrivalDay(ctx), departureDay(ctx)];
    if (want === list.length) return { days: renumber(list), setAside: spare };
  }

  const hasDeparture = () => list.length >= 2 && DEPARTURE.test(list[list.length - 1].title);

  while (list.length > want) {
    // Middle days go first; the departure day is only removed when nothing else is left to remove.
    const index = hasDeparture() && list.length > 2 ? list.length - 2 : list.length - 1;
    const [removed] = list.splice(index, 1);
    spare.push(removed);
  }

  while (list.length < want) {
    const restored = spare.pop();
    const usedTitles = new Set(list.map((d) => d.title.trim().toLowerCase()));
    const day =
      restored ??
      (list.length === 1 && ARRIVAL.test(list[0].title) && want === 2
        ? departureDay(ctx)
        : middleDay(ctx, usedTitles, Math.max(0, list.length - 1)));
    if (restored && DEPARTURE.test(restored.title) && !hasDeparture()) {
      list.push(restored);
    } else if (hasDeparture()) {
      list.splice(list.length - 1, 0, day);
    } else {
      list.push(day);
    }
  }

  return { days: renumber(list), setAside: spare };
}

/** Fill empty titles/descriptions with drafted text, keeping anything already written. */
export function fillEmptyDays(days: ItineraryDay[], ctx: ItineraryContext): ItineraryDay[] {
  const used = new Set(days.map((d) => d.title.trim().toLowerCase()).filter(Boolean));
  return days.map((day, i) => {
    if (day.title.trim() && day.description.trim()) return day;
    const draft =
      days.length === 1
        ? singleDay(ctx)
        : i === 0
          ? arrivalDay(ctx)
          : i === days.length - 1
            ? departureDay(ctx)
            : middleDay(ctx, used, i - 1);
    used.add(draft.title.toLowerCase());
    return {
      ...day,
      title: day.title.trim() || draft.title,
      description: day.description.trim() || draft.description,
      suggested: true,
    };
  });
}
