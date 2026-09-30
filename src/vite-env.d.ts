/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GOOGLE_MAPS_KEY?: string;
  readonly VITE_CESIUM_ION_TOKEN?: string;
  /** Optional extra ion tokens (VITE_CESIUM_ION_TOKEN_1 … _9); one is picked at random per visit. */
  readonly VITE_CESIUM_ION_TOKEN_1?: string;
}
