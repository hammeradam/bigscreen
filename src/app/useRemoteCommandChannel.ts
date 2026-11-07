import { useCallback, useLayoutEffect, useReducer, useRef } from "react";
import { flushSync } from "react-dom";
import { applyRemoteCommand } from "../features/phone/controller";
import type { RemoteCommand } from "../platform/directProtocol";
type DispatchCommand = (command: RemoteCommand) => Promise<void>;
export function useRemoteCommandChannel({
  registerDispatch,
  setEnabled,
  enabled,
  onCast,
  onNext,
  onShow,
}: {
  registerDispatch: (dispatch: DispatchCommand) => void;
  setEnabled: (enabled: boolean) => void;
  enabled: boolean;
  onCast?: (command: RemoteCommand) => void | Promise<void>;
  onNext?: () => void | Promise<void>;
  onShow?: (command: RemoteCommand) => void | Promise<void>;
}) {
  const [, commitVersion] = useReducer((value: number) => value + 1, 0);
  const commitWaiters = useRef<Array<() => void>>([]);
  useLayoutEffect(() => {
    const waiters = commitWaiters.current;
    commitWaiters.current = [];
    for (const resolve of waiters) resolve();
  });
  const commit = useCallback(
    () =>
      new Promise<void>((resolve) => {
        commitWaiters.current.push(resolve);
        flushSync(() => commitVersion());
      }),
    [],
  );
  const waitForFocus = useCallback(
    () =>
      new Promise<void>((resolve) => {
        let finished = false;
        let timer: ReturnType<typeof setTimeout>;
        const finish = () => {
          if (finished) return;
          finished = true;
          clearTimeout(timer);
          resolve();
        };
        timer = setTimeout(finish, 250);
        const started = performance.now();
        const check = () => {
          const active = document.activeElement as HTMLElement | null;
          if (active?.dataset.focus || performance.now() - started >= 250)
            finish();
          else requestAnimationFrame(check);
        };
        check();
      }),
    [],
  );
  const dispatchRemote = useCallback(
    async (command: RemoteCommand) => {
      if (command.type === "show") await onShow?.(command);
      else await applyRemoteCommand(command, onCast, onNext);
      await commit();
      // Route focus is restored on a short timer. Wait for a focusable
      // destination before a later batched key acts on the wrong screen.
      if (command.type === "key") await waitForFocus();
    },
    [commit, onCast, onNext, onShow, waitForFocus],
  );
  useLayoutEffect(
    () => registerDispatch(dispatchRemote),
    [registerDispatch, dispatchRemote],
  );
  useLayoutEffect(() => {
    setEnabled(enabled);
  }, [setEnabled, enabled]);
}
