export const NETWORK = import.meta.env.VITE_APP_NETWORK ?? "testnet";
export const APTOS_API_KEY = import.meta.env.VITE_APTOS_API_KEY;
export const CONTRACT_ADDRESS = import.meta.env.VITE_CONTRACT_ADDRESS ?? "0x1";
export const MODULE_ADDRESS = CONTRACT_ADDRESS;
export const CONTRACT_MODULE = `${CONTRACT_ADDRESS}::CropInsurance`;

// Contract module constants
export const CONTRACT = {
  ADDRESS: CONTRACT_ADDRESS,
  MODULE: 'CropInsurance',
  FULL_MODULE: `${CONTRACT_ADDRESS}::CropInsurance`
} as const;

// Smart contract constants
export const POLICY_STATUS = {
  ACTIVE: 1,
  CLAIMED: 2,
  EXPIRED: 3
} as const;

export const WEATHER_THRESHOLDS = {
  DROUGHT_THRESHOLD_MM: 50,
  FLOOD_THRESHOLD_MM: 200,
  MIN_TEMP_THRESHOLD: 5,
  MAX_TEMP_THRESHOLD: 45
} as const;
