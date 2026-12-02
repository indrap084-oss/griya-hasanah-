import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { Moon, Sun } from 'lucide-react';

type ThemeMode = 'light' | 'dark';

interface ThemeContextValue {
  theme: ThemeMode;
  isDark: boolean;
  toggleTheme: () => void;
}

const STORAGE_KEY = 'ipl_theme_mode';

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // ignore storage access issues
  }
  return 'light';
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  isDark: false,
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const initial = getInitialTheme();
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', initial === 'dark');
    }
    return initial;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // ignore storage access issues
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, isDark: theme === 'dark', toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

interface ThemeSwitchProps {
  variant?: 'header' | 'sidebar' | 'compact';
}

export function ThemeSwitch({ variant = 'header' }: ThemeSwitchProps) {
  const { isDark, toggleTheme } = useTheme();

  if (variant === 'sidebar') {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={isDark}
        aria-label={isDark ? 'Matikan mode gelap' : 'Aktifkan mode gelap'}
        onClick={toggleTheme}
        className="w-full flex items-center justify-between gap-3 px-3.5 py-2 rounded-lg text-sm text-slate-200 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
      >
        <span className="flex items-center gap-3">
          {isDark ? (
            <Moon className="w-4 h-4 shrink-0 text-amber-300" />
          ) : (
            <Sun className="w-4 h-4 shrink-0 text-amber-300" />
          )}
          <span>Mode Gelap</span>
        </span>
        <span
          aria-hidden="true"
          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
            isDark ? 'bg-[#15803D]' : 'bg-white/25'
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
              isDark ? 'translate-x-4.5' : 'translate-x-1'
            }`}
          />
        </span>
      </button>
    );
  }

  if (variant === 'compact') {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={isDark}
        aria-label={isDark ? 'Matikan mode gelap' : 'Aktifkan mode gelap'}
        onClick={toggleTheme}
        title={isDark ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
        className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
      >
        {isDark ? (
          <Moon className="w-4 h-4 text-amber-300 shrink-0" />
        ) : (
          <Sun className="w-4 h-4 text-amber-300 shrink-0" />
        )}
        <span
          aria-hidden="true"
          className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
            isDark ? 'bg-[#15803D]' : 'bg-white/30'
          }`}
        >
          <span
            className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
              isDark ? 'translate-x-3.5' : 'translate-x-0.5'
            }`}
          />
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? 'Matikan mode gelap' : 'Aktifkan mode gelap'}
      onClick={toggleTheme}
      className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
    >
      {isDark ? (
        <Moon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      ) : (
        <Sun className="w-3.5 h-3.5 text-amber-600 shrink-0" />
      )}
      <span>{isDark ? 'Mode Gelap' : 'Mode Terang'}</span>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-4.5 w-8 shrink-0 items-center rounded-full transition-colors ${
          isDark ? 'bg-[#15803D]' : 'bg-slate-300'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
            isDark ? 'translate-x-4' : 'translate-x-0.5'
          }`}
        />
      </span>
    </button>
  );
}
