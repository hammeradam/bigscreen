import {
  decodeDirectStatus,
  decodeDirectCommands,
} from "../../platform/directSchemas";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { directRequest } from "../../platform/directTransport";
import { messageOf } from "../../lib/errors";
import { directProviderEvent, isDirectHost } from "../../platform/runtime";
import type {
  DirectStatus,
  RemoteCommand,
} from "../../platform/directProtocol";
import {
  createPhoneController,
  type PhoneController,
  type PhoneControllerState,
} from "./controller";
import { PhonePairingDialog } from "./PhonePairingDialog";
type PhoneRemoteValue = {
  status?: DirectStatus;
  error: string;
  busy: boolean;
  direct: boolean;
  enabled: boolean;
  openDialog: () => void;
  closeDialog: () => void;
  approve: () => void;
  reject: () => void;
  renew: () => void;
  pairAnother: () => void;
  forget: (id: string) => void;
};
type PhoneActionsValue = {
  registerDispatch: (dispatch: DispatchCommand) => void;
  setEnabled: (enabled: boolean) => void;
};
type DispatchCommand = (command: RemoteCommand) => Promise<void>;
const PhoneRemoteContext = createContext<PhoneRemoteValue | null>(null);
const PhoneActionsContext = createContext<PhoneActionsValue | null>(null);
export function usePhoneRemote() {
  const value = useContext(PhoneRemoteContext);
  if (!value)
    throw new Error("Phone remote controls require PhoneRemoteProvider.");
  return value;
}
export function usePhoneRemoteActions() {
  const value = useContext(PhoneActionsContext);
  if (!value)
    throw new Error("Phone remote actions require PhoneRemoteProvider.");
  return value;
}
export function PhoneRemoteProvider({ children }: { children: ReactNode }) {
  const direct = isDirectHost();
  const [enabled, setEnabledState] = useState(false);
  const [state, setState] = useState<PhoneControllerState>({});
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [dismissed, setDismissed] = useState<string>();
  const controller = useRef<PhoneController>();
  const dispatchRef = useRef<DispatchCommand>(async () => {});
  const registerDispatch = useCallback((dispatch: DispatchCommand) => {
    dispatchRef.current = dispatch;
  }, []);
  const setEnabled = useCallback((value: boolean) => {
    setEnabledState(value);
  }, []);
  useEffect(() => {
    if (!isDirectHost()) return;
    const current = createPhoneController({
      status: (signal) =>
        directRequest("/tv/status", undefined, {
          signal,
          decode: decodeDirectStatus,
        }),
      commands: (signal) =>
        directRequest("/tv/commands", undefined, {
          signal,
          decode: decodeDirectCommands,
        }),
      report: (body, signal) => directRequest("/tv/state", body, { signal }),
      dispatch: (command) => dispatchRef.current(command),
      visible: () => !document.hidden,
      onChange: setState,
    });
    controller.current = current;
    current.start();
    const suspend = () => {
      current.suspend();
      setOpen(false);
      setActionError("");
      setDismissed(undefined);
    };
    window.addEventListener(directProviderEvent, suspend);
    return () => {
      window.removeEventListener(directProviderEvent, suspend);
      current.stop();
      if (controller.current === current) controller.current = undefined;
    };
  }, []);
  const message = useCallback((error: unknown) => {
    setActionError(messageOf(error, "Connection unavailable."));
  }, []);
  const act = useCallback(
    async (path: string, body: unknown = {}) => {
      setBusy(true);
      setActionError("");
      try {
        await directRequest(path, body);
        await controller.current?.refresh();
      } catch (error) {
        message(error);
      } finally {
        setBusy(false);
      }
    },
    [message],
  );
  const pending = state.status?.pending;
  const closeDialog = useCallback(() => {
    setOpen(false);
    if (pending) {
      setDismissed(pending.id);
      void directRequest("/tv/reject", { id: pending.id }).catch(() => {});
    }
  }, [pending]);
  const openDialog = useCallback(() => {
    setOpen(true);
    const status = state.status;
    if (!status?.paired && !status?.pairing) void act("/tv/pairing");
  }, [act, state.status]);
  const value: PhoneRemoteValue = {
    status: state.status,
    error: actionError || state.error || "",
    busy,
    direct,
    enabled,
    openDialog,
    closeDialog,
    approve: () => pending && void act("/tv/approve", { id: pending.id }),
    reject: () => pending && void act("/tv/reject", { id: pending.id }),
    renew: () => void act("/tv/pairing"),
    pairAnother: () => void act("/tv/pairing"),
    forget: (id: string) => void act("/tv/disconnect", { id }),
  };
  const actions = useMemo<PhoneActionsValue>(
    () => ({ registerDispatch, setEnabled }),
    [registerDispatch, setEnabled],
  );
  return (
    <PhoneActionsContext.Provider value={actions}>
      <PhoneRemoteContext.Provider value={value}>
        {children}
        <PhonePairingDialog open={open} dismissed={dismissed} />
      </PhoneRemoteContext.Provider>
    </PhoneActionsContext.Provider>
  );
}
