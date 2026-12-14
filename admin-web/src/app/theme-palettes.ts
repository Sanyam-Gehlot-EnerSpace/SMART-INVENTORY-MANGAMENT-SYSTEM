import type { ThemePreference } from '../features/auth/auth-api';

export type Theme = 'light' | 'dark';
export type ThemePalette = ThemePreference;

export interface ThemePaletteDefinition {
  id: ThemePalette;
  label: string;
  lightCanvasStart: string;
  lightCanvasEnd: string;
  lightAccent: string;
  darkCanvasStart: string;
  darkCanvasEnd: string;
  darkAccent: string;
}

export const THEME_PALETTES: ThemePaletteDefinition[] = [
  {
    id: 'CLASSIC',
    label: 'Classic',
    lightCanvasStart: '#8A9BB5',
    lightCanvasEnd: '#B7C3D8',
    lightAccent: '#3B5BFF',
    darkCanvasStart: '#0B1020',
    darkCanvasEnd: '#1A2340',
    darkAccent: '#8AA0FF',
  },
  {
    id: 'OCEAN',
    label: 'Ocean',
    lightCanvasStart: '#EAF3FC',
    lightCanvasEnd: '#CFE4F8',
    lightAccent: '#0B66C3',
    darkCanvasStart: '#081626',
    darkCanvasEnd: '#102A45',
    darkAccent: '#66B2FF',
  },
  {
    id: 'TEAL',
    label: 'Teal',
    lightCanvasStart: '#E8F6F4',
    lightCanvasEnd: '#CBEAE5',
    lightAccent: '#0F766E',
    darkCanvasStart: '#071B1A',
    darkCanvasEnd: '#0F3331',
    darkAccent: '#4FD1C5',
  },
  {
    id: 'LAVENDER',
    label: 'Lavender',
    lightCanvasStart: '#F1EDFC',
    lightCanvasEnd: '#DDD3F8',
    lightAccent: '#6D28D9',
    darkCanvasStart: '#140E26',
    darkCanvasEnd: '#261B47',
    darkAccent: '#B794F4',
  },
  {
    id: 'SAND',
    label: 'Sand',
    lightCanvasStart: '#FAF3EA',
    lightCanvasEnd: '#F0E0CB',
    lightAccent: '#8A5A2B',
    darkCanvasStart: '#1B140E',
    darkCanvasEnd: '#302419',
    darkAccent: '#E0A96D',
  },
  {
    id: 'SLATE',
    label: 'Slate',
    lightCanvasStart: '#EEF1F5',
    lightCanvasEnd: '#D9E0E9',
    lightAccent: '#334155',
    darkCanvasStart: '#0F141C',
    darkCanvasEnd: '#1E293B',
    darkAccent: '#94A3B8',
  },
];

export const VALID_PALETTE_IDS = new Set<ThemePalette>(
  THEME_PALETTES.map((p) => p.id),
);
