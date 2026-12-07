import { NextRequest, NextResponse } from "next/server";
import type { ForecastEntry, ForecastResponse } from "@/lib/weather-types";

const FORECAST_URL = "https://api.openweathermap.org/data/2.5/forecast";

type OwmForecastResponse = {
  city: { name: string; country: string; timezone?: number };
  list: Array<{
    dt: number;
    dt_txt: string;
    main: { temp: number; temp_min: number; temp_max: number; humidity: number };
    weather: Array<{ id: number; description: string; icon: string }>;
    wind?: { speed: number };
    pop: number;
  }>;
};

export async function GET(request: NextRequest) {
  const apiKey = process.env.OPENWEATHER_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "サーバーに OPENWEATHER_API_KEY が設定されていません。" },
      { status: 500 }
    );
  }

  const searchParams = request.nextUrl.searchParams;
  const lat = searchParams.get("lat");
  const lon = searchParams.get("lon");

  if (!lat || !lon) {
    return NextResponse.json(
      { error: "緯度(lat)と経度(lon)を指定してください。" },
      { status: 400 }
    );
  }

  const url = `${FORECAST_URL}?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(
    lon
  )}&units=metric&lang=ja&appid=${apiKey}`;

  const res = await fetch(url, { cache: "no-store" });

  if (!res.ok) {
    if (res.status === 401) {
      return NextResponse.json(
        { error: "APIキーが無効です。.env.local の OPENWEATHER_API_KEY を確認してください。" },
        { status: 401 }
      );
    }
    return NextResponse.json(
      { error: "天気予報の取得に失敗しました。" },
      { status: res.status }
    );
  }

  const data = (await res.json()) as OwmForecastResponse;

  const list: ForecastEntry[] = data.list.map((entry) => ({
    dt: entry.dt,
    dtText: entry.dt_txt,
    temp: entry.main.temp,
    tempMin: entry.main.temp_min,
    tempMax: entry.main.temp_max,
    humidity: entry.main.humidity,
    pop: entry.pop,
    windSpeed: entry.wind?.speed ?? 0,
    weatherId: entry.weather[0]?.id ?? 800,
    description: entry.weather[0]?.description ?? "",
    icon: entry.weather[0]?.icon ?? "01d",
  }));

  const forecast: ForecastResponse = {
    city: {
      name: data.city.name,
      country: data.city.country,
      timezone: data.city.timezone ?? 0,
    },
    list,
  };

  return NextResponse.json(forecast);
}
