import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { DemoApi } from "@/demo/api";
import { DemoStore } from "@/demo/store";
import { DemoTools } from "@/demo/tools";
import { LiveApi } from "@/services/live-api";
import type { Api } from "@/services/types";

/** "demo" is made-up data in this browser tab. "live" is the FastAPI server. */
export type Source = "demo" | "live";

type DataContextValue = {
  source: Source;
  setSource: (source: Source) => void;
  apiKey: string;
  setApiKey: (key: string) => void;
  api: Api;
  demo: { store: DemoStore; api: DemoApi; tools: DemoTools };
  /** Loads everything on screen again. */
  refresh: () => void;
};

const DataContext = createContext<DataContextValue | undefined>(undefined);

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage is blocked. The choice lasts until the page is reloaded.
  }
};
const tabStorage = () => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

const firstSource = (): Source => {
  const saved = read("data_source");
  if (saved === "demo" || saved === "live") return saved;
  return import.meta.env.VITE_DATA_SOURCE === "live" ? "live" : "demo";
};

export function DataProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [source, setSourceState] = useState<Source>(firstSource);
  const [apiKey, setApiKeyState] = useState(() => read("api_key") ?? "");

  const demo = useMemo(() => {
    const store = new DemoStore(tabStorage());
    return { store, api: new DemoApi(store), tools: new DemoTools(store) };
  }, []);

  const refresh = useCallback(() => void queryClient.invalidateQueries(), [queryClient]);

  const value = useMemo<DataContextValue>(
    () => ({
      source,
      setSource: (next) => {
        write("data_source", next);
        setSourceState(next);
      },
      apiKey,
      setApiKey: (key) => {
        write("api_key", key);
        setApiKeyState(key);
        refresh();
      },
      api: source === "demo" ? demo.api : new LiveApi(apiKey),
      demo,
      refresh,
    }),
    [source, apiKey, demo, refresh],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const context = useContext(DataContext);
  if (!context) throw new Error("useData must be used within DataProvider");
  return context;
}
