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
  description: string;
  icon: string;
};

export type ForecastResponse = {
  city: {
    name: string;
    country: string;
  };
  list: ForecastEntry[];
};
