/**
 * 予報カードに表示する「ひとことアドバイス」の判定ロジック。
 *
 * - OpenWeather の 5日間/3時間予報で取得済みのデータだけを使う（追加APIなし）
 * - しきい値はすべてこのファイル冒頭の定数にまとめてあるので、ここを変えれば判定が変わる
 * - 判定関数は数値を受け取って結果を返すだけの純粋関数（UIに依存しない）
 */

// ───────────────────────── しきい値（ここを変更すれば判定が変わる） ─────────────────────────

/** 傘判定: 降水確率(%) */
export const UMBRELLA_THRESHOLDS = {
  /** これ以上なら「傘を持って行こう」（強調表示） */
  required: 50,
  /** これ以上なら「折りたたみ傘があると安心」 */
  foldable: 30,
} as const;

/** 服装判定: 最高気温(℃)。上から順に「この値以上か」を判定する */
export const CLOTHING_THRESHOLDS = {
  shortSleeve: 25, // 25℃以上: 半袖
  longSleeve: 20, // 20〜24℃: 長袖1枚
  lightJacket: 15, // 15〜19℃: 薄手の上着
  coat: 10, // 10〜14℃: コート
  // 10℃未満: しっかり防寒
} as const;

/** 洗濯物判定 */
export const LAUNDRY_THRESHOLDS = {
  /** 降水確率(%)がこれ以上なら部屋干し */
  indoorPop: 50,
  /** 湿度(%)がこれ未満なら「乾きやすい」 */
  dryHumidity: 60,
  /** 平均風速(m/s)がこれ以上なら「風あり」 */
  windySpeed: 2,
} as const;

/**
 * OpenWeather の天気ID（weather[0].id）による分類。
 * https://openweathermap.org/weather-conditions
 *   2xx: 雷雨 / 3xx: 霧雨 / 5xx: 雨 / 6xx: 雪 / 800: 快晴 / 801: 晴れ(雲少し)
 */
export function isWetWeather(weatherId: number): boolean {
  const group = Math.floor(weatherId / 100);
  return group === 2 || group === 3 || group === 5 || group === 6;
}

/** 「晴れ」とみなす天気ID（801=雲少し まで晴れ扱い） */
export const SUNNY_WEATHER_IDS: readonly number[] = [800, 801];

// ───────────────────────── 型 ─────────────────────────

export type UmbrellaAdvice = {
  level: "required" | "foldable";
  text: string;
};

export type ClothingAdvice = {
  text: string;
};

export type LaundryAdvice = {
  level: "indoor" | "great" | "ok";
  text: string;
};

/** 1日分の判定に必要な値（すべて既存の予報データから算出できるもの） */
export type DayAdviceInput = {
  /** その日の最大降水確率(%) 0〜100 */
  popPercent: number;
  /** その日の最高気温(℃) */
  tempMax: number;
  /** その日の平均湿度(%) */
  humidity: number;
  /** その日の平均風速(m/s) */
  windSpeed: number;
  /** その日の代表（昼）の天気ID。カードに表示しているアイコンと同じもの */
  mainWeatherId: number;
  /** その日の全時間帯の天気ID */
  weatherIds: number[];
};

export type DayAdvice = {
  umbrella: UmbrellaAdvice | null;
  clothing: ClothingAdvice;
  laundry: LaundryAdvice;
};

// ───────────────────────── 判定関数 ─────────────────────────

/** 1. 傘いる？判定（不要なら null = 表示しない） */
export function getUmbrellaAdvice(popPercent: number): UmbrellaAdvice | null {
  if (popPercent >= UMBRELLA_THRESHOLDS.required) {
    return { level: "required", text: "☂️ 傘を持って行こう" };
  }
  if (popPercent >= UMBRELLA_THRESHOLDS.foldable) {
    return { level: "foldable", text: "🌂 折りたたみ傘があると安心" };
  }
  return null;
}

/** 2. 服装アドバイス（最高気温で判定） */
export function getClothingAdvice(tempMax: number): ClothingAdvice {
  if (tempMax >= CLOTHING_THRESHOLDS.shortSleeve) return { text: "👕 半袖でOK" };
  if (tempMax >= CLOTHING_THRESHOLDS.longSleeve) return { text: "👔 長袖1枚くらい" };
  if (tempMax >= CLOTHING_THRESHOLDS.lightJacket) return { text: "🧥 薄手の上着があると安心" };
  if (tempMax >= CLOTHING_THRESHOLDS.coat) return { text: "🧥 コートがほしい" };
  return { text: "🧣 しっかり防寒" };
}

/** 3. 洗濯物指数（降水確率・湿度・風速・天気で判定） */
export function getLaundryAdvice(
  input: Pick<DayAdviceInput, "popPercent" | "humidity" | "windSpeed" | "mainWeatherId" | "weatherIds">
): LaundryAdvice {
  const rainForecast = input.weatherIds.some(isWetWeather);
  if (rainForecast || input.popPercent >= LAUNDRY_THRESHOLDS.indoorPop) {
    return { level: "indoor", text: "部屋干し推奨" };
  }

  const sunny = SUNNY_WEATHER_IDS.includes(input.mainWeatherId);
  const dry = input.humidity < LAUNDRY_THRESHOLDS.dryHumidity;
  const windy = input.windSpeed >= LAUNDRY_THRESHOLDS.windySpeed;
  if (sunny && dry && windy) {
    return { level: "great", text: "外干し◎" };
  }

  return { level: "ok", text: "外干し○（早めに取り込もう）" };
}

/** 3つのアドバイスをまとめて返す */
export function getDayAdvice(input: DayAdviceInput): DayAdvice {
  return {
    umbrella: getUmbrellaAdvice(input.popPercent),
    clothing: getClothingAdvice(input.tempMax),
    laundry: getLaundryAdvice(input),
  };
}
