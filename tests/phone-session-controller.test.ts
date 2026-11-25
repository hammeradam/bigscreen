import { expect, it, vi } from "vitest";
import {
  createController,
  type ControllerPorts,
} from "../src/phone/core/controller";
it("disposal drops a pending pairing response without starting a session", async () => {
  let resolve!: (value: unknown) => void;
  const request = vi.fn(
    () =>
      new Promise<unknown>((done) => {
        resolve = done;
      }),
  );
  const update = vi.fn();
  const saveToken = vi.fn();
  const schedule = vi.fn(() => 1);
  const ports: ControllerPorts = {
    request,
    openEventStream: async () => null,
    loadToken: () => "",
    saveToken,
    loadLayout: () => "buttons",
    saveLayout: () => {},
    now: () => 0,
    hidden: () => false,
    onVisibility: () => () => {},
    schedule,
    clearTimer: () => {},
    feedback: () => {},
  };
  const controller = createController("challenge", update, ports);
  controller.start();
  const pending = controller.actions.pair("Phone");
  controller.dispose();
  update.mockClear();
  resolve({
    requestId: "id",
    requestToken: "secret",
    confirmationCode: "123456",
  });
  await pending;
  expect(update).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledTimes(1);
  expect(schedule).not.toHaveBeenCalled();
});
