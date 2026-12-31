import {
  DEFAULT_ANIME_CARD_HEIGHT,
  DEFAULT_ANIME_CARD_WIDTH,
} from "@/components/animeCard";
import { useUserStore } from "@/hooks/useUserStore";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

const BASE_FONT_SIZE = 16;
export const DEFAULT_TV_MODE_FONT_SIZE = 22;

interface TvModeContextValue {
  tvMode: boolean;
  toggle: () => void;
  cardHeight: number;
  cardWidth: number;
  /** How much bigger everything is; 1 outside of TV mode. */
  tvScale: number;
  tvFontSize: number;
  setTvFontSize: (size?: number) => void;
}

const TvModeContext = createContext<TvModeContextValue>({
  tvMode: false,
  toggle: () => {
    /* empty */
  },
  cardHeight: DEFAULT_ANIME_CARD_HEIGHT,
  cardWidth: DEFAULT_ANIME_CARD_WIDTH,
  tvScale: 1,
  tvFontSize: DEFAULT_TV_MODE_FONT_SIZE,
  setTvFontSize: () => {
    /* empty */
  },
});

export const TvModeProvider = ({ children }: { children: ReactNode }) => {
  const { userStore } = useUserStore();
  const [tvMode, setTvMode] = useState(false);
  const [tvFontSize, setTvFontSizeState] = useState(DEFAULT_TV_MODE_FONT_SIZE);

  useEffect(() => {
    if (!userStore?.tvModeScale) {
      return;
    }
    setTvFontSizeState(userStore.tvModeScale);
    document.documentElement.style.setProperty(
      "--tv-font-size",
      `${userStore.tvModeScale}px`,
    );
  }, [userStore]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F11") {
        e.preventDefault();
        void (async () => {
          const win = getCurrentWindow();
          const isFs = await win.isFullscreen();
          await win.setFullscreen(!isFs);
        })();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const setTvFontSize = useCallback(
    (size?: number) => {
      if (!size) {
        size = DEFAULT_TV_MODE_FONT_SIZE;
      }
      setTvFontSizeState(size);
      document.documentElement.style.setProperty("--tv-font-size", `${size}px`);
    },
    [setTvFontSizeState, document],
  );

  const toggle = useCallback(() => {
    setTvMode((prev) => {
      console.log("Toggle TV mode");
      const next = !prev;
      document.documentElement.classList.toggle("tv-mode", next);
      if (userStore?.fullscreenOnTvMode) {
        void getCurrentWindow().setFullscreen(next);
      }
      return next;
    });
  }, [setTvMode, userStore?.fullscreenOnTvMode]);

  const tvScale = tvMode ? tvFontSize / BASE_FONT_SIZE : 1;
  const cardHeight = Math.round(DEFAULT_ANIME_CARD_HEIGHT * tvScale);
  const cardWidth = Math.round(DEFAULT_ANIME_CARD_WIDTH * tvScale);

  const contextValue = useMemo(
    () => ({
      tvMode,
      toggle,
      cardHeight,
      cardWidth,
      tvScale,
      tvFontSize,
      setTvFontSize,
    }),
    [tvMode, toggle, cardHeight, cardWidth, tvScale, tvFontSize, setTvFontSize],
  );

  return (
    <TvModeContext.Provider value={contextValue}>
      {children}
    </TvModeContext.Provider>
  );
};

export const useTvMode = () => useContext(TvModeContext);
