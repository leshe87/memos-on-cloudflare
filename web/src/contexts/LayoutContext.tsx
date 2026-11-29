import { createContext, type ReactNode, useContext, useState } from "react";

export type SidebarPosition = "left" | "right";
export type EditorPosition = "top" | "bottom";
export type ContentAlign = "sidebar" | "center";

export interface LayoutSettings {
  sidebarPosition: SidebarPosition;
  sidebarWidth: number;
  sidebarGap: number;
  sidebarOuterMargin: number;
  editorPosition: EditorPosition;
  editorWidth: number;
  memoListWidth: number;
  editorHeight: number;
  contentAlign: ContentAlign;
}

export const DEFAULT_LAYOUT_SETTINGS: LayoutSettings = {
  sidebarPosition: "left",
  sidebarWidth: 256,
  sidebarGap: 8,
  sidebarOuterMargin: 16,
  editorPosition: "top",
  editorWidth: 672,
  memoListWidth: 672,
  editorHeight: 30,
  contentAlign: "sidebar",
};

export const SIDEBAR_WIDTH_MIN = 224;
export const SIDEBAR_WIDTH_MAX = 400;
export const SIDEBAR_GAP_MIN = 0;
export const SIDEBAR_GAP_MAX = 48;
export const SIDEBAR_OUTER_MARGIN_MIN = 0;
export const SIDEBAR_OUTER_MARGIN_MAX = 48;
export const EDITOR_WIDTH_MIN = 480;
export const EDITOR_WIDTH_MAX = 1200;
export const MEMO_LIST_WIDTH_MIN = 480;
export const MEMO_LIST_WIDTH_MAX = 1200;
export const EDITOR_HEIGHT_MIN = 30;
export const EDITOR_HEIGHT_MAX = 480;

const LOCAL_STORAGE_KEY = "memos-layout-setting";

interface LayoutContextValue {
  layout: LayoutSettings;
  updateLayout: (patch: Partial<LayoutSettings>) => void;
  resetLayout: () => void;
}

const LayoutContext = createContext<LayoutContextValue | null>(null);

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const clampSetting = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? clamp(Math.round(value), min, max) : fallback;

const sanitizeSettings = (data: Partial<LayoutSettings>): LayoutSettings => ({
  sidebarPosition: data.sidebarPosition === "right" ? "right" : "left",
  sidebarWidth: clampSetting(data.sidebarWidth, SIDEBAR_WIDTH_MIN, SIDEBAR_WIDTH_MAX, DEFAULT_LAYOUT_SETTINGS.sidebarWidth),
  sidebarGap: clampSetting(data.sidebarGap, SIDEBAR_GAP_MIN, SIDEBAR_GAP_MAX, DEFAULT_LAYOUT_SETTINGS.sidebarGap),
  sidebarOuterMargin: clampSetting(
    data.sidebarOuterMargin,
    SIDEBAR_OUTER_MARGIN_MIN,
    SIDEBAR_OUTER_MARGIN_MAX,
    DEFAULT_LAYOUT_SETTINGS.sidebarOuterMargin,
  ),
  editorPosition: data.editorPosition === "bottom" ? "bottom" : "top",
  editorWidth: clampSetting(data.editorWidth, EDITOR_WIDTH_MIN, EDITOR_WIDTH_MAX, DEFAULT_LAYOUT_SETTINGS.editorWidth),
  memoListWidth: clampSetting(data.memoListWidth, MEMO_LIST_WIDTH_MIN, MEMO_LIST_WIDTH_MAX, DEFAULT_LAYOUT_SETTINGS.memoListWidth),
  editorHeight: clampSetting(data.editorHeight, EDITOR_HEIGHT_MIN, EDITOR_HEIGHT_MAX, DEFAULT_LAYOUT_SETTINGS.editorHeight),
  // Older saved settings have no contentAlign field; anything other than
  // "center" falls back to the default "sidebar".
  contentAlign: data.contentAlign === "center" ? "center" : "sidebar",
});

export function LayoutProvider({ children }: { children: ReactNode }) {
  const getInitialSettings = (): LayoutSettings => {
    try {
      const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (cached) {
        const data = JSON.parse(cached) as Partial<LayoutSettings>;
        // Migration: the old default sidebar gap was 16, the new default is 8.
        // A stored value of exactly 16 cannot be distinguished from the old
        // default, so it is migrated to 8 as well.
        const migrated = data.sidebarGap === 16;
        if (migrated) {
          data.sidebarGap = 8;
        }
        // Older saved settings may still carry `contentWidth`; it is ignored here.
        const settings = sanitizeSettings(data);
        if (migrated) {
          try {
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(settings));
          } catch (error) {
            console.warn("Failed to persist migrated layout settings:", error);
          }
        }
        return settings;
      }
    } catch (error) {
      console.warn("Failed to load layout settings from localStorage:", error);
    }
    return DEFAULT_LAYOUT_SETTINGS;
  };

  const [layout, setLayout] = useState(getInitialSettings);

  const persistToStorage = (newSettings: LayoutSettings) => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(newSettings));
    } catch (error) {
      console.warn("Failed to persist layout settings:", error);
    }
  };

  const updateLayout = (patch: Partial<LayoutSettings>) => {
    setLayout((prev) => {
      const newSettings = sanitizeSettings({ ...prev, ...patch });
      persistToStorage(newSettings);
      return newSettings;
    });
  };

  const resetLayout = () => {
    persistToStorage(DEFAULT_LAYOUT_SETTINGS);
    setLayout(DEFAULT_LAYOUT_SETTINGS);
  };

  return <LayoutContext.Provider value={{ layout, updateLayout, resetLayout }}>{children}</LayoutContext.Provider>;
}

export function useLayout() {
  const context = useContext(LayoutContext);
  if (!context) {
    throw new Error("useLayout must be used within LayoutProvider");
  }
  return context;
}
