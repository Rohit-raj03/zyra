import React, { useState, useEffect, useMemo } from "react";
import { CloudOff, RefreshCw, MapPin } from "lucide-react";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { useWeather } from "../hooks/useWeather.js";
import { useWeatherSkyBg } from "../../../shared/utils/weatherSkyBg.js";
import "./DashboardWeatherClock.css";

function LiveClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const timeStr = now.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  const dateStr = now.toLocaleDateString("en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  return (
    <div className="text-right shrink-0">
      <div className="text-base sm:text-lg font-bold text-slate-900 leading-none tabular-nums">
        {timeStr}
      </div>
      <div className="mt-1.5 text-xs text-slate-400 leading-none">
        {dateStr}
      </div>
    </div>
  );
}

// Weather condition + Day/Night dono combine karke exact sky state return karna
// `deviceIsNight` sirf tab use hota jab weather payload me day/flag hi na ho
// (purana cached entry). Naya data hamesha API ke `isDay` ko prefer karta hai,
// kyunki wo us location ke hisaab se hota hai jiska weather fetch hua hai.
function getSkyType(weather, deviceIsNight = false) {
  if (!weather) return null;
  const raw = `${weather.icon || ""} ${weather.label || ""}`.toLowerCase();

  const dayFlag =
    typeof weather.isDay === "boolean"
      ? weather.isDay
      : typeof weather.is_day === "number"
        ? weather.is_day !== 0
        : null;

  const isNight =
    dayFlag !== null
      ? !dayFlag
      : raw.includes("night") || raw.includes("moon") || deviceIsNight;

  if (
    raw.includes("thunder") ||
    raw.includes("storm") ||
    raw.includes("lightning")
  ) {
    return isNight ? "storm-night" : "storm";
  }
  if (
    raw.includes("snow") ||
    raw.includes("sleet")
  ) {
    return isNight ? "snow-night" : "snow";
  }
  if (
    raw.includes("rain") ||
    raw.includes("drizzle") ||
    raw.includes("shower")
  ) {
    return isNight ? "rain-night" : "rain";
  }
  if (
    raw.includes("cloud") ||
    raw.includes("overcast") ||
    raw.includes("fog") ||
    raw.includes("mist") ||
    raw.includes("haze")
  ) {
    return isNight ? "cloudy-night" : "cloudy";
  }
  return isNight ? "night" : "clear";
}

const RAIN_DROPS = Array.from({ length: 14 }, (_, i) => ({
  "--x": `${14 + ((i * 31) % 86)}%`,
  "--d": ((i * 0.618) % 1).toFixed(3),
  "--len": `${11 + ((i * 5) % 8)}px`,
}));

const SNOW_FLAKES = Array.from({ length: 12 }, (_, i) => ({
  "--x": `${10 + ((i * 37) % 84)}%`,
  "--d": ((i * 0.583) % 1).toFixed(3),
  "--size": `${4 + ((i * 3) % 4)}px`,
}));

const isNightHour = (date) => {
  const hour = date.getHours();
  return hour >= 18 || hour < 6;
};

/**
 * Tracks whether the device clock sits inside the rough night window. `getSkyType`
 * only consults this when the payload has no day/night flag, so the value must be
 * re-evaluated across the 18:00 / 06:00 boundary — otherwise the memoised sky
 * would stay stuck on the day variant until the next weather refetch.
 */
const useDeviceIsNight = () => {
  const [deviceIsNight, setDeviceIsNight] = useState(() =>
    isNightHour(new Date())
  );

  useEffect(() => {
    const id = globalThis.setInterval(() => {
      const next = isNightHour(new Date());
      setDeviceIsNight((prev) => (prev === next ? prev : next));
    }, 30_000);
    return () => globalThis.clearInterval(id);
  }, []);

  return deviceIsNight;
};

// Cached/stale payloads can carry a renamed or missing icon. The component is
// keyed on the icon name by its caller, so a later icon change remounts it with
// fresh state instead of leaving a previously hidden image hidden forever.
const FALLBACK_ICON = "/weather-icons/partly-cloudy-day.svg";

function WeatherIcon({ icon }) {
  const [src, setSrc] = useState(`/weather-icons/${icon}`);
  const [hidden, setHidden] = useState(false);

  if (hidden) return null;

  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      onError={() => {
        if (src === FALLBACK_ICON) {
          setHidden(true);
          return;
        }
        setSrc(FALLBACK_ICON);
      }}
      className="h-12 w-12 object-contain shrink-0 drop-shadow-md"
    />
  );
}

export const DashboardWeatherClock = () => {
  const { weather, loading, error, offline, retryWeather } = useWeather();
  const deviceIsNight = useDeviceIsNight();
  const [skyBgEnabled] = useWeatherSkyBg();

  // Divider zaroori hai jab bhi koi block (data / loading / error) render ho.
  const showWeatherBlock = Boolean(weather || error || loading);

  const skyType = useMemo(
    () => getSkyType(weather, deviceIsNight),
    [weather, deviceIsNight],
  );
  const hasActiveSky = Boolean(skyBgEnabled && weather && skyType);

  return (
    <div
      className={`wx-banner-widget w-full sm:w-auto flex items-center justify-between sm:justify-end gap-2.5 sm:gap-3 shrink-0 transition-colors duration-500 ${
        hasActiveSky
          ? "pt-5 pb-4 px-5 sm:py-5 sm:pl-16 sm:pr-6 text-white rounded-b-xl sm:rounded-b-none sm:rounded-r-xl"
          : "border-t border-slate-100 pt-3 mt-3 px-6 pb-5 sm:border-t-0 sm:py-5 sm:pr-6 sm:pl-0 sm:mt-0"
      }`}
    >
      {/* Living Sky Backdrop (Day & Night Weather Variants) */}
      {hasActiveSky && (
        <div
          className="wx-banner-sky-wrap"
          data-wx={skyType}
          aria-hidden="true"
        >
          {/* 1. Clear Day */}
          <div className="wx-banner-sky" data-key="clear">
            <span className="wx-banner-blob wx-banner-blob--cool" />
            <span className="wx-banner-blob wx-banner-blob--glow" />
          </div>

          {/* 2. Clear Night */}
          <div className="wx-banner-sky" data-key="night">
            <span className="wx-banner-stars" />
            <span className="wx-banner-blob wx-banner-blob--moon" />
          </div>

          {/* 3. Cloudy Day */}
          <div className="wx-banner-sky" data-key="cloudy">
            <span className="wx-banner-blob wx-banner-blob--cloud" />
          </div>

          {/* 4. Cloudy Night */}
          <div className="wx-banner-sky" data-key="cloudy-night">
            <span className="wx-banner-blob wx-banner-blob--night-cloud" />
            <span className="wx-banner-blob wx-banner-blob--moon" />
          </div>

          {/* 5. Rain Day */}
          <div className="wx-banner-sky" data-key="rain">
            <span className="wx-banner-blob wx-banner-blob--cloud" />
            <span className="wx-banner-rain">
              {RAIN_DROPS.map((style, idx) => (
                <span key={idx} style={style} />
              ))}
            </span>
          </div>

          {/* 6. Rain Night */}
          <div className="wx-banner-sky" data-key="rain-night">
            <span className="wx-banner-blob wx-banner-blob--night-cloud" />
            <span className="wx-banner-rain">
              {RAIN_DROPS.map((style, idx) => (
                <span key={idx} style={style} />
              ))}
            </span>
          </div>

          {/* 7. Storm Day */}
          <div className="wx-banner-sky" data-key="storm">
            <span className="wx-banner-blob wx-banner-blob--cloud" />
            <span className="wx-banner-rain">
              {RAIN_DROPS.map((style, idx) => (
                <span key={idx} style={style} />
              ))}
            </span>
            <span className="wx-banner-flash" />
          </div>

          {/* 8. Storm Night */}
          <div className="wx-banner-sky" data-key="storm-night">
            <span className="wx-banner-blob wx-banner-blob--night-cloud" />
            <span className="wx-banner-rain">
              {RAIN_DROPS.map((style, idx) => (
                <span key={idx} style={style} />
              ))}
            </span>
            <span className="wx-banner-flash" />
          </div>

          {/* 9. Snow Day */}
          <div className="wx-banner-sky" data-key="snow">
            <span className="wx-banner-blob wx-banner-blob--cloud" />
            <span className="wx-banner-snow">
              {SNOW_FLAKES.map((style, idx) => (
                <span key={idx} style={style} />
              ))}
            </span>
          </div>

          {/* 10. Snow Night */}
          <div className="wx-banner-sky" data-key="snow-night">
            <span className="wx-banner-blob wx-banner-blob--night-cloud" />
            <span className="wx-banner-snow">
              {SNOW_FLAKES.map((style, idx) => (
                <span key={idx} style={style} />
              ))}
            </span>
          </div>
        </div>
      )}

      {error && !weather ? (
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
            <CloudOff className="w-5 h-5 text-slate-400" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-700 leading-none whitespace-nowrap">
                Weather unavailable
              </span>
              <Button
                type="button"
                variant="subtle"
                size="sm"
                onClick={retryWeather}
                leftIcon={<RefreshCw className="w-3 h-3" aria-hidden="true" />}
                className="px-2.5 py-1 text-[11px] leading-none shrink-0"
              >
                Retry
              </Button>
            </div>
            <div className="mt-1.5 text-xs text-slate-400 leading-none">
              {offline ? "You're offline" : "Weather service unreachable"}
            </div>
          </div>
        </div>
      ) : loading && !weather ? (
        <div
          className="flex items-center gap-3 min-w-0 animate-pulse"
          aria-label="Loading weather"
        >
          <div className="w-10 h-10 rounded-xl bg-surface-subtle shrink-0" />
          <div>
            <div className="flex items-center gap-2">
              <div className="h-4.5 w-12 rounded bg-surface-subtle" />
              <div className="h-4 w-20 rounded-full bg-surface-subtle" />
            </div>
            <div className="mt-1.5 h-3 w-32 rounded bg-surface-subtle" />
          </div>
        </div>
      ) : weather ? (
        <div className="flex items-center gap-2 min-w-0">
          <WeatherIcon key={weather.icon} icon={weather.icon} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className={`text-base sm:text-lg font-bold leading-none tabular-nums ${
                  hasActiveSky
                    ? "text-white drop-shadow-[0_1px_2px_rgba(15,23,42,0.28)]"
                    : "text-slate-900"
                }`}
              >
                {weather.temperature}°C
              </span>
              <span
                className={`text-[11px] font-medium px-2 py-0.5 rounded-full leading-none whitespace-nowrap ${
                  hasActiveSky
                    ? "text-white bg-white/20 backdrop-blur-[2px]"
                    : "text-slate-500 bg-slate-100/80"
                }`}
              >
                {weather.label}
              </span>
            </div>
            {weather.location && (
              <div
                className={`mt-1.5 flex items-center gap-1 text-xs leading-none ${
                  hasActiveSky
                    ? "text-white/90 drop-shadow-[0_1px_2px_rgba(15,23,42,0.25)]"
                    : "text-slate-400"
                }`}
              >
                <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-32 sm:max-w-40">
                  {weather.location}
                </span>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {showWeatherBlock && (
        <div
          className={`h-8 sm:h-9 w-px shrink-0 ${
            hasActiveSky ? "bg-white/25" : "bg-slate-200/80"
          }`}
          aria-hidden="true"
        />
      )}

      <div
        className={
          hasActiveSky
            ? "**:text-white! drop-shadow-[0_1px_2px_rgba(15,23,42,0.25)]"
            : ""
        }
      >
        <LiveClock />
      </div>
    </div>
  );
};

export default DashboardWeatherClock;
