import { expect, it, vi } from "vitest";
import {
  createController,
  type ControllerPorts,
} from "../src/phone/core/controller";
it.each(["dispose", "replace"] as const)(
  "drops pending pairing results after %s",
  async (end) => {
    let resolve!: (value: unknown) => void;
    let reject!: (reason: Error) => void;
    const request = vi.fn(
      () =>
        new Promise<unknown>((done, fail) => {
          resolve = done;
          reject = fail;
        }),
    );
    const update = vi.fn();
    const schedule = vi.fn(() => 1);
    const ports: ControllerPorts = {
      request,
      openEventStream: async () => null,
      loadToken: () => "",
      saveToken: vi.fn(),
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
    if (end === "dispose") {
      controller.dispose();
      resolve({
        requestId: "id",
        requestToken: "secret",
        confirmationCode: "123456",
      });
    } else {
      controller.actions.acceptCode("replacement");
      reject(Error("Old pairing failed"));
    }
    update.mockClear();
    await pending;
    expect(update).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(1);
    expect(schedule).not.toHaveBeenCalled();
  },
);
