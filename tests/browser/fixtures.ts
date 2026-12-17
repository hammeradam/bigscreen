import { test as base } from "@playwright/test";
import { catalog, demoEpisodes } from "../fixtures/catalog";

const genreNames: Record<number, string> = {
  28: "Action",
  12: "Adventure",
  80: "Crime",
  18: "Drama",
  14: "Fantasy",
  878: "Science Fiction",
  53: "Thriller",
};
const raw = (m: (typeof catalog)[number]) => ({
  ...m,
  media_type: m.type,
  name: m.title,
  release_date: `${m.year}-01-01`,
  first_air_date: `${m.year}-01-01`,
  poster_path: m.poster,
  backdrop_path: m.backdrop,
  vote_average: m.rating,
  genres: m.genres.map((name) => ({
    id: Number(
      Object.entries(genreNames).find(([, value]) => value === name)?.[0] || 0,
    ),
    name,
  })),
  seasons: m.seasons?.map((s) => ({
    season_number: s.number,
    name: s.name,
    episode_count: s.episodes,
  })),
  credits: {
    crew: [{ job: "Director", name: m.director }],
    cast: m.cast?.map((name) => ({ name })),
  },
  recommendations: {
    results: catalog
      .filter((other) => other.type === m.type && other.id !== m.id)
      .slice(0, 6)
      .map((other) => ({
        id: other.id,
        title: other.title,
        media_type: other.type,
        poster_path: other.poster,
      })),
  },
});
export const test = base.extend({
  page: async ({ page }, use) => {
    // Keep ordinary UI checks independent of the public image CDN. Tests of
    // image colors, loading and failures register their own route afterward.
    await page.route("https://image.tmdb.org/**", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><path fill="#303030" d="M0 0h320v180H0z"/></svg>',
      }),
    );
    // Seed only new profiles; reloads and disconnects retain their real state.
    await page.addInitScript(() => {
      const request = indexedDB.open("cinesphere", 1);
      request.onupgradeneeded = () => {
        for (const name of [
          "settings",
          "saved",
          "progress",
          "sources",
          "cache",
        ])
          if (!request.result.objectStoreNames.contains(name))
            request.result.createObjectStore(name);
      };
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("settings", "readwrite");
        const store = tx.objectStore("settings");
        const read = store.get("preferences");
        read.onsuccess = () => {
          if (!read.result)
            store.put({ token: "fixture-token" }, "preferences");
        };
        tx.oncomplete = () => db.close();
      };
    });
    await page.route("https://api.themoviedb.org/3/**", async (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname.replace("/3", "");
      if (path === "/authentication")
        return route.fulfill({ json: { success: true } });
      if (path.startsWith("/genre/"))
        return route.fulfill({
          json: {
            genres: Object.entries(genreNames).map(([id, name]) => ({
              id: Number(id),
              name,
            })),
          },
        });
      if (path.includes("/season/"))
        return route.fulfill({
          json: {
            episodes: demoEpisodes.map((e) => ({
              ...e,
              episode_number: e.number,
              name: e.title,
              still_path: e.still,
              air_date: e.airDate,
            })),
          },
        });
      const details = path.match(/^\/(movie|tv)\/(\d+)$/);
      if (details) {
        const media = catalog.find(
          (m) => m.type === details[1] && m.id === Number(details[2]),
        );
        return route.fulfill({ json: media ? raw(media) : {} });
      }
      let items = catalog.filter((m) =>
        path.includes("/movie")
          ? m.type === "movie"
          : path.includes("/tv")
            ? m.type === "tv"
            : true,
      );
      const query = url.searchParams.get("query");
      if (query)
        items = items.filter((m) =>
          `${m.title} ${m.genres.join(" ")}`
            .toLowerCase()
            .includes(query.toLowerCase()),
        );
      const genre = url.searchParams.get("with_genres");
      if (genre)
        items = items.filter((m) =>
          m.genres.includes(genreNames[Number(genre)]),
        );
      const sort = url.searchParams.get("sort_by") || "";
      if (sort.includes("date"))
        items.sort(
          (a, b) =>
            (Number(a.year) - Number(b.year)) * (sort.endsWith("asc") ? 1 : -1),
        );
      if (sort === "vote_average.desc")
        items.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
      await route.fulfill({
        json: { results: items.map(raw), total_pages: 1 },
      });
    });
    await page.route("https://api.theintrodb.org/**", (route) =>
      route.fulfill({ json: {} }),
    );
    await use(page);
  },
});
