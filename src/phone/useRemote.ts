import { useEffect, useRef, useState } from "react";
import { readChallenge } from "./core/pairing";
import { createController, initialSnapshot } from "./core/controller";
export type { RemoteSnapshot, RemoteActions } from "./core/controller";

export function useRemote() {
  const [initialChallenge] = useState(readChallenge);
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const controller = useRef<ReturnType<typeof createController> | null>(null);
  if (!controller.current)
    controller.current = createController(initialChallenge, setSnapshot);
  useEffect(() => {
    controller.current!.start();
    return () => controller.current!.dispose();
  }, []);
  return { ...snapshot, actions: controller.current.actions };
}
