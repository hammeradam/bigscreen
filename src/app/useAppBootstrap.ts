import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { storage } from "../lib/storage";
import { registerRemote } from "../lib/remote";
import { defaults, type Preferences } from "../types";
export function useAppBootstrap(
  load: () => Promise<unknown>,
  report: (message: string) => void,
): {
  preferences: Preferences;
  setPreferences: Dispatch<SetStateAction<Preferences>>;
  catalogScope: string;
  setCatalogScope: Dispatch<SetStateAction<string>>;
  ready: boolean;
} {
  const [preferences, setPreferences] = useState(defaults);
  const [catalogScope, setCatalogScope] = useState("boot");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    registerRemote();
    Promise.all([storage.preferences(), load(), storage.catalogScope()])
      .then(([prefs, _library, scope]) => {
        setPreferences(prefs);
        setCatalogScope(scope);
      })
      .catch(() =>
        report(
          "Local storage is unavailable. Settings and progress cannot be saved. Enable IndexedDB and reload.",
        ),
      )
      .finally(() => setReady(true));
  }, [report, load]);
  return {
    preferences,
    setPreferences,
    catalogScope,
    setCatalogScope,
    ready,
  };
}
