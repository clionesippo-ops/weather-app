import { NextRequest, NextResponse } from "next/server";
import type { GeocodeResult } from "@/lib/weather-types";

const GEO_BASE = "https://api.openweathermap.org/geo/1.0";

export async function GET(request: NextRequest) {
  const apiKey = process.env.OPENWEATHER_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "サーバーに OPENWEATHER_API_KEY が設定されていません。" },
      { status: 500 }
    );
  }

  const searchParams = request.nextUrl.searchParams;
  const q = searchParams.get("q");
  const lat = searchParams.get("lat");
  const lon = searchParams.get("lon");

  let url: string;
  if (q) {
    url = `${GEO_BASE}/direct?q=${encodeURIComponent(q)}&limit=5&appid=${apiKey}`;
  } else if (lat && lon) {
    url = `${GEO_BASE}/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&limit=1&appid=${apiKey}`;
  } else {
    return NextResponse.json(
      { error: "都市名(q)または緯度経度(lat, lon)を指定してください。" },
      { status: 400 }
    );
  }

  const res = await fetch(url);

  if (!res.ok) {
    if (res.status === 401) {
      return NextResponse.json(
        { error: "APIキーが無効です。.env.local の OPENWEATHER_API_KEY を確認してください。" },
        { status: 401 }
      );
    }
    return NextResponse.json(
      { error: "地名の検索に失敗しました。" },
      { status: res.status }
    );
  }

  const data = (await res.json()) as Array<{
    name: string;
    state?: string;
    country: string;
    lat: number;
    lon: number;
  }>;

  const results: GeocodeResult[] = data.map((item) => ({
    name: item.name,
    state: item.state,
    country: item.country,
    lat: item.lat,
    lon: item.lon,
  }));

  if (q) {
    // OpenWeatherMap の direct geocoding は関連度順を保証しないため、
    // クエリと完全一致する地名を優先的に先頭へ並べ替える。
    const queryLower = q.trim().toLowerCase();
    results.sort((a, b) => {
      const aExact = a.name.toLowerCase() === queryLower ? 0 : 1;
      const bExact = b.name.toLowerCase() === queryLower ? 0 : 1;
      return aExact - bExact;
    });
  }

  if (results.length === 0) {
    return NextResponse.json(
      { error: "該当する都市が見つかりませんでした。" },
      { status: 404 }
    );
  }

  return NextResponse.json({ results });
}
