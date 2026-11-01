import { useSelector } from "@tanstack/react-store";
import type { NavigationStore } from "./navigation";

export function useNavigation(navigation: NavigationStore) {
  const history = useSelector(navigation.store, (state) => state.history);
  const exit = useSelector(navigation.store, (state) => state.exit);
  const onboardingStarted = useSelector(
    navigation.store,
    (state) => state.onboardingStarted,
  );
  const tabRevision = useSelector(
    navigation.store,
    (state) => state.tabRevision,
  );
  const generation = useSelector(navigation.store, (state) => state.generation);
  return {
    route: history[history.length - 1],
    exit,
    onboardingStarted,
    tabRevision,
    generation,
    navigate: navigation.navigate,
    back: navigation.back,
    selectTab: navigation.selectTab,
    rememberDetails: navigation.rememberDetails,
    setOnboardingStarted: navigation.setOnboardingStarted,
    clearExit: navigation.clearExit,
  };
}
