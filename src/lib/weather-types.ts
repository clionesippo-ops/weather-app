export type GeocodeResult = {
  name: string;
  state?: string;
  country: string;
  lat: number;
  lon: number;
};

export type ForecastEntry = {
  dt: number;
  dtText: string;
  temp: number;
  tempMin: number;
  tempMax: number;
  humidity: number;
  pop: number;
  /** 風速 (m/s) */
  windSpeed: number;
  /** 天気ID (weather[0].id) https://openweathermap.org/weather-conditions */
  weatherId: number;
  description: string;
  icon: string;
};

export type ForecastResponse = {
  city: {
    name: string;
    country: string;
    /** UTCからの時差（秒）。例: 日本は 32400 */
    timezone: number;
  };
  list: ForecastEntry[];
};

/** AIひとこと解説 API (/api/ai-comment) に送る1コマ分の予報 */
export type AiCommentEntry = {
  dt: number;
  temp: number;
  pop: number;
  description: string;
};

export type AiCommentRequest = {
  city: string;
  /** UTCからの時差（秒） */
  timezone: number;
  entries: AiCommentEntry[];
};

export type AiCommentResponse = { comment: string } | { error: string };
