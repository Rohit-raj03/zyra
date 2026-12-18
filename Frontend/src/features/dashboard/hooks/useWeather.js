import { useState, useEffect, useCallback, useRef } from "react";
import { createAbortError, isAbortError } from "../utils/requestCache.js";

export const WEATHER_CACHE_KEY = "zyra_weather_cache_v1";
const CACHE_SCHEMA_VERSION = 4;
const CACHE_TTL_MS = 20 * 60 * 1000; // 20 minutes
const CACHE_CHECK_INTERVAL_MS = 60 * 1000; // 1 minute
const FETCH_TIMEOUT_MS = 10000; // 10 seconds
const GEO_TIMEOUT_MS = 10000; // 10 seconds
const GEO_SAFETY_TIMEOUT_MS = GEO_TIMEOUT_MS + 1000;
// ipwho.is resolves this region far more reliably than geojs.io, which has been
// observed reporting a different city for the same public IP. geojs.io is kept
// as a secondary source in case the primary provider is temporarily down.
const IP_LOOKUP_SOURCES = [
  "https://ipwho.is/",
  "https://get.geojs.io/v1/ip/geo.json",
];
const IP_LOOKUP_TIMEOUT_MS = 4000; // total budget across all sources
const IP_LOOKUP_SOURCE_TIMEOUT_MS = 2500; // per-source budget
const GEOCODE_TIMEOUT_MS = 4000; // reverse geocoding must not delay weather

const MIST_FOG_CODES = new Set([45, 48]);
const RAIN_CODES = new Set([
  51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82,
]);
const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);
const THUNDER_CODES = new Set([95, 96, 99]);

const TIMEZONE_COORDS = {
  "Asia/Kolkata": { lat: 28.6139, lon: 77.209 },
  "Asia/Calcutta": { lat: 28.6139, lon: 77.209 },
  "Asia/Dubai": { lat: 25.2048, lon: 55.2708 },
  "America/New_York": { lat: 40.7128, lon: -74.006 },
  "America/Chicago": { lat: 41.8781, lon: -87.6298 },
  "America/Denver": { lat: 39.7392, lon: -104.9903 },
  "America/Los_Angeles": { lat: 34.0522, lon: -118.2437 },
  "Europe/London": { lat: 51.5074, lon: -0.1278 },
  "Europe/Paris": { lat: 48.8566, lon: 2.3522 },
  "Europe/Berlin": { lat: 52.52, lon: 13.405 },
  "Asia/Tokyo": { lat: 35.6762, lon: 139.6503 },
  "Asia/Singapore": { lat: 1.3521, lon: 103.8198 },
  "Australia/Sydney": { lat: -33.8688, lon: 151.2093 },
  UTC: { lat: 51.5074, lon: -0.1278 },
};

const DEFAULT_FALLBACK_COORDS = { lat: 40.7128, lon: -74.006 };

export const mapWeatherCode = (weatherCode, isDay = 1) => {
  const day = Boolean(isDay);
  const code = Number(weatherCode);

  if (
    weatherCode === null ||
    weatherCode === undefined ||
    weatherCode === "" ||
    !Number.isFinite(code)
  ) {
    return {
      icon: day ? "partly-cloudy-day.svg" : "partly-cloudy-night.svg",
      label: "Pleasant",
      condition: "cloudy",
    };
  }

  if (code === 0) {
    return {
      icon: day ? "clear-day.svg" : "clear-night.svg",
      label: "Clear Sky",
      condition: "clear",
    };
  }
  if (code === 1 || code === 2) {
    return {
      icon: day ? "partly-cloudy-day.svg" : "partly-cloudy-night.svg",
      label: "Partly Cloudy",
      condition: "cloudy",
    };
  }
  if (code === 3) {
    return { icon: "overcast.svg", label: "Overcast", condition: "cloudy" };
  }
  if (MIST_FOG_CODES.has(code)) {
    return { icon: "mist.svg", label: "Misty", condition: "cloudy" };
  }
  if (RAIN_CODES.has(code)) {
    return { icon: "rain.svg", label: "Rainy", condition: "rain" };
  }
  if (SNOW_CODES.has(code)) {
    return { icon: "snow.svg", label: "Snowy", condition: "snow" };
  }
  if (THUNDER_CODES.has(code)) {
    return {
      icon: "thunderstorms-rain.svg",
      label: "Thunderstorm",
      condition: "storm",
    };
  }

  return {
    icon: day ? "partly-cloudy-day.svg" : "partly-cloudy-night.svg",
    label: "Pleasant",
    condition: "cloudy",
  };
};

export const clearCachedWeather = () => {
  try {
    localStorage.removeItem(WEATHER_CACHE_KEY);
  } catch {
    // Ignore storage removal errors
  }
};

export const readCachedWeather = (allowStale = false) => {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    // Schema bump discards caches written before coordsSource tracking; their
    // location may have come from a stale timezone/default fallback.
    if (parsed?.schema !== CACHE_SCHEMA_VERSION) return null;
    const isFresh =
      typeof parsed?.timestamp === "number" &&
      Date.now() - parsed.timestamp < CACHE_TTL_MS;
    if (
      parsed?.data &&
      typeof parsed.data.temperature === "number" &&
      typeof parsed.data.icon === "string" &&
      typeof parsed.data.location === "string" &&
      (allowStale || isFresh)
    ) {
      return parsed.data;
    }
  } catch {
    // Ignore storage read/parse errors
  }
  return null;
};

/**
 * Returns the timestamp (ms) of the last successful weather cache write, or
 * null when there is no readable cache. Used to schedule TTL-based refreshes.
 */
export const readCachedTimestamp = () => {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.schema !== CACHE_SCHEMA_VERSION) return null;
    return typeof parsed?.timestamp === "number" ? parsed.timestamp : null;
  } catch {
    // Ignore storage read/parse errors
  }
  return null;
};

export const readCachedCoords = () => {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    // Only trust coordinates proven to come from browser geolocation. Older
    // caches wrote timezone/default fallback coords without a source marker and
    // would otherwise pin the widget to the wrong city forever.
    if (
      parsed?.schema === CACHE_SCHEMA_VERSION &&
      parsed?.coordsSource === "geolocation" &&
      parsed?.coords &&
      typeof parsed.coords.lat === "number" &&
      typeof parsed.coords.lon === "number"
    ) {
      return parsed.coords;
    }
  } catch {
    // Ignore storage read/parse errors
  }
  return null;
};

export const writeCachedWeather = (data, coords = null) => {
  try {
    const validCoords =
      coords &&
      typeof coords.lat === "number" &&
      typeof coords.lon === "number"
        ? coords
        : null;
    // Only persist coordinates proven to come from geolocation. Reusing the
    // previous cache's coords when this fetch used IP/timezone would pin the
    // widget to an old city after the user moves or denies permission.
    localStorage.setItem(
      WEATHER_CACHE_KEY,
      JSON.stringify({
        schema: CACHE_SCHEMA_VERSION,
        timestamp: Date.now(),
        data,
        ...(validCoords
          ? { coords: validCoords, coordsSource: "geolocation" }
          : {}),
      })
    );
  } catch {
    // Ignore storage quota errors
  }
};

const getTimezoneFallbackCoords = () => {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && TIMEZONE_COORDS[tz]) {
      return TIMEZONE_COORDS[tz];
    }
  } catch {
    // Ignore Intl errors
  }
  return DEFAULT_FALLBACK_COORDS;
};

/**
 * City-level coordinates derived from the public IP address. Used only when the
 * browser geolocation API is unavailable or denied, so the widget still follows
 * the user's actual locality instead of the much coarser timezone fallback.
 */
export const fetchIpCoordinates = async ({
  fetchImpl = globalThis.fetch,
  signal,
} = {}) => {
  if (typeof fetchImpl !== "function" || signal?.aborted) return null;

  const deadline = Date.now() + IP_LOOKUP_TIMEOUT_MS;

  for (const url of IP_LOOKUP_SOURCES) {
    if (signal?.aborted) return null;
    const remaining = deadline - Date.now();
    if (remaining <= 0) return null;

    const controller = new AbortController();
    const onAbort = () => controller.abort();
    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }
    const timeoutId = globalThis.setTimeout(
      () => controller.abort(),
      Math.min(remaining, IP_LOOKUP_SOURCE_TIMEOUT_MS)
    );

    try {
      const res = await fetchImpl(url, {
        signal: controller.signal,
      });
      if (!res?.ok) continue;
      const json = await res.json();
      // ipwho.is returns `success: false` with a 200 status for failures.
      if (json?.success === false) continue;
      const lat = Number(json?.latitude);
      const lon = Number(json?.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      return { lat, lon };
    } catch {
      // Try the next provider before falling back to cache/timezone.
    } finally {
      globalThis.clearTimeout(timeoutId);
      if (signal) {
        signal.removeEventListener("abort", onAbort);
      }
    }
  }

  return null;
};

export const resolveCoordinates = ({
  navigatorObj = typeof navigator !== "undefined" ? navigator : undefined,
  readCoordsFn = readCachedCoords,
  signal,
  geoTimeoutMs = GEO_SAFETY_TIMEOUT_MS,
  fetchImpl = globalThis.fetch,
  ipLookupFn,
} = {}) => {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    let fallbackStarted = false;
    let safetyTimerId = null;
    let onAbort = null;

    const cleanup = () => {
      if (safetyTimerId !== null) {
        globalThis.clearTimeout(safetyTimerId);
        safetyTimerId = null;
      }
      if (signal && onAbort) {
        signal.removeEventListener("abort", onAbort);
      }
    };

    const resolveOnce = (coords, source) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({ ...coords, source });
    };

    const fallback = () => {
      if (settled || fallbackStarted) return;
      fallbackStarted = true;

      const lookupIp =
        ipLookupFn ||
        ((opts = {}) =>
          fetchIpCoordinates({ fetchImpl, signal: opts.signal ?? signal }));

      Promise.resolve()
        .then(() => lookupIp({ signal }))
        .then((ipCoords) => {
          if (settled) return;
          if (
            ipCoords &&
            typeof ipCoords.lat === "number" &&
            typeof ipCoords.lon === "number"
          ) {
            resolveOnce(ipCoords, "ip");
            return;
          }
          const cached = readCoordsFn();
          if (cached) {
            resolveOnce(cached, "cache");
            return;
          }
          resolveOnce(getTimezoneFallbackCoords(), "timezone");
        })
        .catch(() => {
          if (settled) return;
          const cached = readCoordsFn();
          if (cached) {
            resolveOnce(cached, "cache");
            return;
          }
          resolveOnce(getTimezoneFallbackCoords(), "timezone");
        });
    };

    if (!navigatorObj?.geolocation?.getCurrentPosition) {
      fallback();
      return;
    }

    if (signal) {
      if (signal.aborted) {
        settled = true;
        reject(createAbortError());
        return;
      }
      onAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(createAbortError());
      };
      signal.addEventListener("abort", onAbort, { once: true });
    }

    if (typeof geoTimeoutMs === "number" && geoTimeoutMs >= 0) {
      safetyTimerId = globalThis.setTimeout(() => {
        fallback();
      }, geoTimeoutMs);
    }

    const startGeolocation = () => {
      try {
        navigatorObj.geolocation.getCurrentPosition(
          (pos) => {
            const lat = pos?.coords?.latitude;
            const lon = pos?.coords?.longitude;
            if (typeof lat === "number" && typeof lon === "number") {
              resolveOnce({ lat, lon }, "geolocation");
            } else {
              fallback();
            }
          },
          () => fallback(),
          { enableHighAccuracy: true, timeout: GEO_TIMEOUT_MS, maximumAge: 60000 }
        );
      } catch {
        fallback();
      }
    };

    // A permission that is already denied stalls `getCurrentPosition` for the
    // full timeout in some browsers. Detect that up front and jump straight to
    // the IP/cache/timezone chain instead of waiting ~5 seconds.
    const permissions = navigatorObj?.permissions;
    if (permissions && typeof permissions.query === "function") {
      Promise.resolve()
        .then(() => permissions.query({ name: "geolocation" }))
        .then((status) => {
          if (settled) return;
          if (status?.state === "denied") {
            fallback();
            return;
          }
          startGeolocation();
        })
        .catch(() => {
          if (!settled) startGeolocation();
        });
    } else {
      startGeolocation();
    }
  });
};

const formatLocation = (geoJson) => {
  const city = (geoJson?.city || geoJson?.locality || "").trim();
  const state = (geoJson?.principalSubdivision || "").trim();
  const country = (geoJson?.countryName || "").trim();
  if (city && state) {
    return city.toLowerCase() === state.toLowerCase()
      ? city
      : `${city}, ${state}`;
  }
  return city || state || country || "";
};

const isBrowserOffline = (navigatorObj) =>
  typeof navigatorObj !== "undefined" && navigatorObj?.onLine === false;

let inFlightWeatherPromise = null;
// Shared controller + caller count so unmounting one consumer aborts the
// request only when no other consumer is still awaiting it.
let inFlightWeather = null;

/**
 * Pure weather loader using Open-Meteo with browser geolocation
 * (`enableHighAccuracy: true`), IP/cache/timezone coordinate fallback, offline
 * short-circuit, and 20-minute caching. Icons and sky condition are derived
 * from the same WMO weather code so local weather always drives both.
 */
export async function loadWeatherData({
  signal,
  navigatorObj = typeof navigator !== "undefined" ? navigator : undefined,
  fetchImpl = globalThis.fetch,
  readCache = readCachedWeather,
  writeCache = writeCachedWeather,
  readCoords = readCachedCoords,
  geoTimeoutMs,
  fetchTimeoutMs = FETCH_TIMEOUT_MS,
  ipLookupFn,
} = {}) {
  if (signal?.aborted) {
    throw createAbortError();
  }

  if (isBrowserOffline(navigatorObj)) {
    const offlineCached = readCache(true);
    if (offlineCached) {
      return { weather: offlineCached, error: false, fromCache: true };
    }
    return { weather: null, error: true, fromCache: false };
  }

  try {
    const coords = await resolveCoordinates({
      navigatorObj,
      readCoordsFn: readCoords,
      signal,
      fetchImpl,
      ...(geoTimeoutMs !== undefined ? { geoTimeoutMs } : {}),
      ...(ipLookupFn !== undefined ? { ipLookupFn } : {}),
    });
    if (signal?.aborted) {
      throw createAbortError();
    }

    const { lat, lon, source } = coords;

    // Both timeout budgets start only once geolocation has settled, so a slow
    // permission prompt can't eat into the API window. Weather and reverse
    // geocoding use separate controllers: a slow geocoder must never abort a
    // weather response that is already available.
    const weatherController = new AbortController();
    const geocodeController = new AbortController();
    const abortFetch = () => {
      weatherController.abort();
      geocodeController.abort();
    };
    const weatherTimeoutId =
      typeof fetchTimeoutMs === "number" && fetchTimeoutMs >= 0
        ? globalThis.setTimeout(
            () => weatherController.abort(),
            fetchTimeoutMs
          )
        : null;
    const geocodeTimeoutId = globalThis.setTimeout(
      () => geocodeController.abort(),
      GEOCODE_TIMEOUT_MS
    );

    if (signal) {
      if (signal.aborted) {
        abortFetch();
      } else {
        signal.addEventListener("abort", abortFetch, { once: true });
      }
    }

    try {
      const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
        lat
      )}&longitude=${encodeURIComponent(
        lon
      )}&current=temperature_2m,is_day,weather_code&timezone=auto`;

      // api-bdc.io avoids the 307 redirect that api.bigdatacloud.net returns.
      const geoUrl = `https://api-bdc.io/data/reverse-geocode-client?latitude=${encodeURIComponent(
        lat
      )}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`;

      // Reverse geocoding runs in parallel but can never fail the weather load:
      // it has its own timeout and falls back to the last known location.
      const geoPromise = fetchImpl(geoUrl, {
        signal: geocodeController.signal,
      })
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null);

      const weatherRes = await fetchImpl(weatherUrl, {
        signal: weatherController.signal,
      });

      if (signal?.aborted) {
        throw createAbortError();
      }

      if (!weatherRes?.ok) {
        throw new Error(`Weather API error: ${weatherRes?.status}`);
      }

      const data = await weatherRes.json();
      const current = data?.current;
      if (!current || typeof current.temperature_2m !== "number") {
        throw new Error("Invalid weather payload");
      }

      const geoResult = await geoPromise;
      const conditionCode = current.weather_code;
      const mapped = mapWeatherCode(conditionCode, current.is_day);
      // Keep the last known location when the geocoder is slow or unavailable,
      // so a transient reverse-geocode failure doesn't blank the widget.
      const location =
        formatLocation(geoResult) || readCache(true)?.location || "";

      const nextWeather = {
        temperature: Math.round(current.temperature_2m),
        isDay: Boolean(current.is_day),
        conditionCode:
          conditionCode === null ||
          conditionCode === undefined ||
          conditionCode === "" ||
          !Number.isFinite(Number(conditionCode))
            ? null
            : Number(conditionCode),
        condition: mapped.condition,
        icon: mapped.icon,
        label: mapped.label,
        location,
        tzId: data?.timezone || "",
      };

      writeCache(nextWeather, source === "geolocation" ? { lat, lon } : null);
      return { weather: nextWeather, error: false, fromCache: false };
    } finally {
      if (weatherTimeoutId !== null) {
        globalThis.clearTimeout(weatherTimeoutId);
      }
      globalThis.clearTimeout(geocodeTimeoutId);
      if (signal) {
        signal.removeEventListener("abort", abortFetch);
      }
    }
  } catch (err) {
    if (signal?.aborted || isAbortError(err, signal)) {
      throw err;
    }
    const staleWeather = readCache(true);
    if (staleWeather) {
      return { weather: staleWeather, error: false, fromCache: true };
    }
    return { weather: null, error: true, fromCache: false };
  }
}

/**
 * Lightweight hook fetching current weather from Open-Meteo and city/state via
 * api-bdc.io reverse geocoding with browser geolocation, offline fallback,
 * online auto-recovery, StrictMode dedupe, and 20-min cache.
 */
export function useWeather() {
  const initialCachedRef = useRef(undefined);
  if (initialCachedRef.current === undefined) {
    initialCachedRef.current = readCachedWeather();
  }

  const [weather, setWeather] = useState(() => initialCachedRef.current);
  const [loading, setLoading] = useState(() => !initialCachedRef.current);
  const [error, setError] = useState(false);
  const [offline, setOffline] = useState(() =>
    isBrowserOffline(typeof navigator !== "undefined" ? navigator : undefined)
  );
  const [retryCount, setRetryCount] = useState(0);

  const loadingRef = useRef(loading);
  const errorRef = useRef(error);
  const forceRefreshRef = useRef(false);
  loadingRef.current = loading;
  errorRef.current = error;

  const retryWeather = useCallback(() => {
    if (loadingRef.current) return;
    clearCachedWeather();
    if (inFlightWeather?.abortTimer != null) {
      globalThis.clearTimeout(inFlightWeather.abortTimer);
    }
    inFlightWeather?.controller.abort();
    inFlightWeather = null;
    inFlightWeatherPromise = null;
    forceRefreshRef.current = true;
    loadingRef.current = true;
    setLoading(true);
    setError(false);
    setRetryCount((count) => count + 1);
  }, []);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.addEventListener !== "function"
    ) {
      return undefined;
    }

    const syncOfflineState = () => {
      setOffline(
        isBrowserOffline(typeof navigator !== "undefined" ? navigator : undefined)
      );
    };

    const handleOnline = () => {
      syncOfflineState();
      if (!loadingRef.current && (errorRef.current || !readCachedWeather())) {
        loadingRef.current = true;
        setLoading(true);
        setError(false);
        setRetryCount((count) => count + 1);
      }
    };

    const handleOffline = () => {
      syncOfflineState();
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  /**
   * The mount effect returns early while a fresh (<20 min) cache is present,
   * so without this the first cache would be shown for the whole session.
   * Rechecks staleness every minute: refreshes once the 20-minute TTL lapses,
   * retries when the cache is missing, and immediately when the tab becomes
   * visible again.
   */
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof document === "undefined" ||
      typeof document.addEventListener !== "function"
    ) {
      return undefined;
    }

    const refreshIfStale = () => {
      if (loadingRef.current) return;
      const timestamp = readCachedTimestamp();
      // `null` means the initial fetch failed or the cache was cleared. Retry
      // instead of waiting a full TTL for a timestamp that will never appear.
      if (timestamp !== null && Date.now() - timestamp < CACHE_TTL_MS) {
        return; // still fresh
      }
      loadingRef.current = true;
      setLoading(true);
      setError(false);
      setRetryCount((count) => count + 1);
    };

    const intervalId = globalThis.setInterval(() => {
      if (document.visibilityState !== "hidden") refreshIfStale();
    }, CACHE_CHECK_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") refreshIfStale();
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      globalThis.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  useEffect(() => {
    const freshCached = !forceRefreshRef.current ? readCachedWeather() : null;
    forceRefreshRef.current = false;

    if (retryCount === 0 && (initialCachedRef.current || freshCached)) {
      const cached = freshCached || initialCachedRef.current;
      setWeather(cached);
      setError(false);
      loadingRef.current = false;
      setLoading(false);
      return undefined;
    }

    if (
      typeof navigator !== "undefined" &&
      navigator.onLine === false
    ) {
      const offlineCached = readCachedWeather(true);
      if (offlineCached) {
        setWeather(offlineCached);
        setError(false);
      } else {
        setError(true);
      }
      loadingRef.current = false;
      setLoading(false);
      return undefined;
    }

    let unmounted = false;

    const applyFallbackOrError = () => {
      const staleWeather = readCachedWeather(true);
      if (staleWeather) {
        setWeather(staleWeather);
        setError(false);
      } else {
        setError(true);
      }
    };

    const startOrJoinFlight = () => {
      if (
        !inFlightWeatherPromise ||
        !inFlightWeather ||
        inFlightWeather.controller.signal.aborted
      ) {
        const controller = new AbortController();
        const nextFlight = {
          controller,
          callers: 0,
          promise: null,
          abortTimer: null,
        };
        inFlightWeather = nextFlight;
        const pending = loadWeatherData({ signal: controller.signal }).finally(() => {
          if (inFlightWeather === nextFlight) {
            if (nextFlight.abortTimer !== null) {
              globalThis.clearTimeout(nextFlight.abortTimer);
            }
            inFlightWeatherPromise = null;
            inFlightWeather = null;
          }
        });
        nextFlight.promise = pending;
        inFlightWeatherPromise = pending;
      }
      if (inFlightWeather.abortTimer !== null) {
        // A StrictMode remount joined before the deferred abort fired.
        globalThis.clearTimeout(inFlightWeather.abortTimer);
        inFlightWeather.abortTimer = null;
      }
      inFlightWeather.callers += 1;
      return inFlightWeather;
    };

    const flight = startOrJoinFlight();

    const run = async () => {
      try {
        const result = await flight.promise;
        if (unmounted) return;
        if (result.weather) {
          setWeather(result.weather);
        }
        setError(Boolean(result.error));
      } catch (err) {
        if (unmounted || isAbortError(err)) return;
        applyFallbackOrError();
      } finally {
        if (!unmounted) {
          loadingRef.current = false;
          setLoading(false);
        }
      }
    };

    run();

    return () => {
      unmounted = true;
      flight.callers -= 1;
      if (flight.callers <= 0 && inFlightWeather === flight) {
        // Defer by a tick so React StrictMode's cleanup + immediate remount
        // rejoins the same in-flight request instead of aborting and refetching.
        flight.abortTimer = globalThis.setTimeout(() => {
          if (flight.callers > 0) return;
          flight.controller.abort();
          if (inFlightWeather === flight) {
            inFlightWeather = null;
            inFlightWeatherPromise = null;
          }
        }, 0);
      }
    };
  }, [retryCount]);

  return { weather, loading, error, offline, retryWeather };
}

export default useWeather;
