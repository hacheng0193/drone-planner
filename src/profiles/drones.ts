import { t } from '../i18n';

export type LensKind = 'wide' | 'hasselblad' | 'tele' | 'longTele';

export interface Lens {
  kind: LensKind;
  /** 35mm-equivalent focal length. */
  focal35: number;
}

export interface DroneProfile {
  id: string;
  name: string;
  lenses: Lens[];
  /** [min, max] gimbal tilt in degrees; negative looks down. */
  gimbalPitchRange: readonly [number, number];
  maxAglMeters: number;
}

// 規格取自 DJI 官方網站;新增機型只需在此加一筆資料。
export const DRONE_PROFILES: DroneProfile[] = [
  { id: 'mini4pro', name: 'DJI Mini 4 Pro', lenses: [{ kind: 'wide', focal35: 24 }], gimbalPitchRange: [-90, 60], maxAglMeters: 120 },
  { id: 'mini5pro', name: 'DJI Mini 5 Pro', lenses: [{ kind: 'wide', focal35: 24 }], gimbalPitchRange: [-90, 60], maxAglMeters: 120 },
  {
    id: 'air3',
    name: 'DJI Air 3',
    lenses: [{ kind: 'wide', focal35: 24 }, { kind: 'tele', focal35: 70 }],
    gimbalPitchRange: [-90, 60],
    maxAglMeters: 120,
  },
  {
    id: 'air3s',
    name: 'DJI Air 3S',
    lenses: [{ kind: 'wide', focal35: 24 }, { kind: 'tele', focal35: 70 }],
    gimbalPitchRange: [-90, 60],
    maxAglMeters: 120,
  },
  {
    id: 'mavic3pro',
    name: 'DJI Mavic 3 Pro',
    lenses: [
      { kind: 'hasselblad', focal35: 24 },
      { kind: 'tele', focal35: 70 },
      { kind: 'longTele', focal35: 166 },
    ],
    gimbalPitchRange: [-90, 35],
    maxAglMeters: 120,
  },
];

export const lensLabel = (lens: Lens): string => t(`lens.${lens.kind}`, { mm: lens.focal35 });

export const DEFAULT_PROFILE_ID = 'mini4pro';

export function getProfile(id: string): DroneProfile {
  return DRONE_PROFILES.find((p) => p.id === id) ?? DRONE_PROFILES.find((p) => p.id === DEFAULT_PROFILE_ID)!;
}

export function getLens(profile: DroneProfile, index: number): Lens {
  return profile.lenses[index] ?? profile.lenses[0];
}
