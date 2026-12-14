import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  VALID_PALETTE_IDS,
  type Theme,
  type ThemePalette,
} from './theme-palettes';

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
  palette: ThemePalette;
  setPalette: (palette: ThemePalette) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const STORAGE_KEY = 'smart-inventory-theme';
const PALETTE_STORAGE_KEY = 'smart-inventory-theme-palette';

function getInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getInitialPalette(): ThemePalette {
  if (typeof window === 'undefined') return 'CLASSIC';
  const stored = window.localStorage.getItem(PALETTE_STORAGE_KEY);
  if (stored && VALID_PALETTE_IDS.has(stored as ThemePalette)) {
    return stored as ThemePalette;
  }
  return 'CLASSIC';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [palette, setPaletteState] = useState<ThemePalette>(getInitialPalette);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    window.localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    if (palette === 'CLASSIC') {
      root.removeAttribute('data-theme-palette');
    } else {
      root.setAttribute('data-theme-palette', palette);
    }
    window.localStorage.setItem(PALETTE_STORAGE_KEY, palette);
  }, [palette]);

  const toggleTheme = useCallback(
    () => setTheme((prev) => (prev === 'light' ? 'dark' : 'light')),
    [],
  );

  const setPalette = useCallback((next: ThemePalette) => {
    if (VALID_PALETTE_IDS.has(next)) {
      setPaletteState(next);
    }
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, palette, setPalette }}>
      {children}
    </ThemeContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
