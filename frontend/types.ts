export interface WeatherData {
  temperature: number;
  humidity: number;
  rainfall: number;
  windSpeed: number;
  forecast: WeatherForecast[];
}

export interface WeatherForecast {
  day: string;
  temp: number;
  rain: number;
}

export interface Policy {
  id: string;
  cropType: string;
  coverageAmount: number;
  premiumPaid: number;
  status: number;
  payoutAmount: number;
}

export interface Farmer {
  name: string;
  location: string;
  farmSizeHectares: number;
  totalPolicies: number;
  isVerified: boolean;
}

export interface PoolStats {
  totalPremium: number;
  totalPayouts: number;
  activePolicies: number;
}
