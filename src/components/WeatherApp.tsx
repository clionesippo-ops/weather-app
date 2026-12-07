"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import type { ForecastResponse, GeocodeResult } from "@/lib/weather-types";
import { getDayAdvice } from "@/lib/advice";
import AiCommentCard from "@/components/AiCommentCard";

type Location = {
  lat: number;
  lon: number;
  label: string;
};

const DEFAULT_LOCATION: Location = {
  lat: 35.6812,
  lon: 139.7671,
  label: "東京",
};

function dateKey(dtText: string) {
  return dtText.slice(0, 10); // "YYYY-MM-DD"
}

function formatDateLabel(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const weekday = ["日", "月", "火", "水", "木", "金", "土"][date.getDay()];
  return `${m}月${d}日(${weekday})`;
}

export default function WeatherApp() {
  const [location, setLocation] = useState<Location>(DEFAULT_LOCATION);
  const [cityInput, setCityInput] = useState("");
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  // forecast と同時に更新する「その予報の都市名」。AIひとことの再生成タイミングを予報と揃えるため
  const [forecastLabel, setForecastLabel] = useState("");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadForecast() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/weather?lat=${location.lat}&lon=${location.lon}`
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "取得に失敗しました。");
        if (cancelled) return;

        setForecast(data as ForecastResponse);
        setForecastLabel(location.label);

        const availableDates = Array.from(
          new Set((data as ForecastResponse).list.map((e) => dateKey(e.dtText)))
        );
        setSelectedDate((prev) =>
          availableDates.includes(prev) ? prev : availableDates[0]
        );
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "エラーが発生しました。");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadForecast();
    return () => {
      cancelled = true;
    };
  }, [location]);

  const availableDates = useMemo(() => {
    if (!forecast) return [];
    return Array.from(new Set(forecast.list.map((e) => dateKey(e.dtText))));
  }, [forecast]);

  const dayEntries = useMemo(() => {
    if (!forecast || !selectedDate) return [];
    return forecast.list.filter((e) => dateKey(e.dtText) === selectedDate);
  }, [forecast, selectedDate]);

  const daySummary = useMemo(() => {
    if (dayEntries.length === 0) return null;
    const tempMin = Math.min(...dayEntries.map((e) => e.tempMin));
    const tempMax = Math.max(...dayEntries.map((e) => e.tempMax));
    const humidity = Math.round(
      dayEntries.reduce((sum, e) => sum + e.humidity, 0) / dayEntries.length
    );
    const pop = Math.round(Math.max(...dayEntries.map((e) => e.pop)) * 100);
    const windSpeed =
      dayEntries.reduce((sum, e) => sum + e.windSpeed, 0) / dayEntries.length;

    const noonEntry =
      dayEntries.find((e) => e.dtText.endsWith("12:00:00")) ?? dayEntries[0];

    return {
      tempMin: Math.round(tempMin),
      tempMax: Math.round(tempMax),
      humidity,
      pop,
      description: noonEntry.description,
      icon: noonEntry.icon,
      windSpeed,
      weatherId: noonEntry.weatherId,
    };
  }, [dayEntries]);

  const dayAdvice = useMemo(() => {
    if (!daySummary) return null;
    return getDayAdvice({
      popPercent: daySummary.pop,
      tempMax: daySummary.tempMax,
      humidity: daySummary.humidity,
      windSpeed: daySummary.windSpeed,
      mainWeatherId: daySummary.weatherId,
      weatherIds: dayEntries.map((e) => e.weatherId),
    });
  }, [daySummary, dayEntries]);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!cityInput.trim()) return;
    setError(null);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(cityInput)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "検索に失敗しました。");
      const first = (data.results as GeocodeResult[])[0];
      const label = [first.name, first.state, first.country]
        .filter(Boolean)
        .join(", ");
      setLocation({ lat: first.lat, lon: first.lon, label });
    } catch (e) {
      setError(e instanceof Error ? e.message : "エラーが発生しました。");
    }
  }

  function handleUseCurrentLocation() {
    if (!("geolocation" in navigator)) {
      setError("このブラウザは位置情報に対応していません。");
      return;
    }
    setError(null);
    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        setLocation({ lat: latitude, lon: longitude, label: "現在地" });
        try {
          const res = await fetch(
            `/api/geocode?lat=${latitude}&lon=${longitude}`
          );
          const data = await res.json();
          if (res.ok) {
            const first = (data.results as GeocodeResult[])[0];
            if (first) {
              const label = [first.name, first.state, first.country]
                .filter(Boolean)
                .join(", ");
              setLocation({ lat: latitude, lon: longitude, label });
            }
          }
        } finally {
          setGeoLoading(false);
        }
      },
      (err) => {
        setGeoLoading(false);
        setError(`現在地の取得に失敗しました: ${err.message}`);
      }
    );
  }

  return (
    <div className="flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          天気予報
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          都市を検索するか現在地を使って、日付ごとの天気予報を確認できます。
        </p>
      </header>

      {forecast && <AiCommentCard city={forecastLabel} forecast={forecast} />}

      <form onSubmit={handleSearch} className="flex gap-2">
        <input
          type="text"
          value={cityInput}
          onChange={(e) => setCityInput(e.target.value)}
          placeholder="都市名を入力 (例: Osaka, Sapporo)"
          className="flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
        />
        <button
          type="submit"
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          検索
        </button>
        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={geoLoading}
          className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          {geoLoading ? "取得中…" : "📍 現在地"}
        </button>
      </form>

      <div className="flex items-center justify-between gap-4">
        <span className="text-sm text-zinc-600 dark:text-zinc-400">
          表示中: <strong className="text-zinc-900 dark:text-zinc-50">{location.label}</strong>
        </span>
        {availableDates.length > 0 && (
          <input
            type="date"
            value={selectedDate}
            min={availableDates[0]}
            max={availableDates[availableDates.length - 1]}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          {error}
        </div>
      )}

      {loading && (
        <div className="rounded-xl border border-zinc-200 px-4 py-10 text-center text-sm text-zinc-500 dark:border-zinc-800">
          読み込み中…
        </div>
      )}

      {!loading && daySummary && (
        <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {formatDateLabel(selectedDate)}
              </p>
              <p className="mt-1 text-lg font-medium text-zinc-900 dark:text-zinc-50">
                {daySummary.description}
              </p>
            </div>
            <Image
              src={`https://openweathermap.org/img/wn/${daySummary.icon}@2x.png`}
              alt={daySummary.description}
              width={64}
              height={64}
            />
          </div>

          <div className="mt-4 grid grid-cols-3 gap-4 text-center">
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">気温</p>
              <p className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">
                {daySummary.tempMin}° / {daySummary.tempMax}°
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">湿度</p>
              <p className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">
                {daySummary.humidity}%
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">降水確率</p>
              <p className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">
                {daySummary.pop}%
              </p>
            </div>
          </div>

          {dayAdvice && (
            <section aria-label="ひとことアドバイス" className="mt-5 flex flex-col gap-2">
              {dayAdvice.umbrella?.level === "required" && (
                <p className="rounded-lg bg-blue-600 px-4 py-3 text-center text-lg font-bold text-white shadow-sm dark:bg-blue-500">
                  {dayAdvice.umbrella.text}
                </p>
              )}
              {dayAdvice.umbrella?.level === "foldable" && (
                <p className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-medium text-blue-800 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200">
                  {dayAdvice.umbrella.text}
                </p>
              )}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-lg bg-zinc-50 px-4 py-2 dark:bg-zinc-800">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">服装</p>
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-50">
                    {dayAdvice.clothing.text}
                  </p>
                </div>
                <div className="rounded-lg bg-zinc-50 px-4 py-2 dark:bg-zinc-800">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">🧺 洗濯物</p>
                  <p
                    className={`text-sm font-medium ${
                      dayAdvice.laundry.level === "indoor"
                        ? "text-blue-700 dark:text-blue-300"
                        : dayAdvice.laundry.level === "great"
                          ? "text-emerald-700 dark:text-emerald-300"
                          : "text-zinc-900 dark:text-zinc-50"
                    }`}
                  >
                    {dayAdvice.laundry.text}
                  </p>
                </div>
              </div>
            </section>
          )}

          <div className="mt-6 flex gap-3 overflow-x-auto pb-2">
            {dayEntries.map((entry) => (
              <div
                key={entry.dt}
                className="flex min-w-[72px] flex-col items-center gap-1 rounded-lg bg-zinc-50 px-2 py-3 text-xs dark:bg-zinc-800"
              >
                <span className="text-zinc-500 dark:text-zinc-400">
                  {entry.dtText.slice(11, 16)}
                </span>
                <Image
                  src={`https://openweathermap.org/img/wn/${entry.icon}.png`}
                  alt={entry.description}
                  width={32}
                  height={32}
                />
                <span className="font-medium text-zinc-900 dark:text-zinc-50">
                  {Math.round(entry.temp)}°
                </span>
                <span className="text-zinc-500 dark:text-zinc-400">
                  {Math.round(entry.pop * 100)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && !daySummary && forecast && (
        <div className="rounded-xl border border-zinc-200 px-4 py-10 text-center text-sm text-zinc-500 dark:border-zinc-800">
          この日の予報データがありません。
        </div>
      )}
    </div>
  );
}
