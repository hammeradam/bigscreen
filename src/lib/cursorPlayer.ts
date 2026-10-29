import {
  directProviderEvent,
  directRequest,
  isDirectHost,
} from "./directRemote";
export const cursorPlayerId = "org.cinesphere.cursor";
export async function launchCursorPlayer(url: string): Promise<void> {
  const parsed = new URL(url);
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    !["vidsrc.buzz", "www.cinezo.st"].includes(parsed.host)
  )
    throw new Error("This player address cannot use cursor controls.");
  if (isDirectHost()) {
    window.dispatchEvent(new Event(directProviderEvent));
    await directRequest("/tv/provider", { url });
    return;
  }
  const platform = window.tizen;
  const launch = platform?.application?.launchAppControl;
  const Control = platform?.ApplicationControl;
  if (!launch || !Control)
    throw new Error(
      "Cursor controls require the CineSphere Cursor companion on a Tizen 9 or newer TV.",
    );
  const control = new Control(
    "http://tizen.org/appcontrol/operation/view",
    url,
    null,
    null,
    null,
    "GROUP",
  );
  await new Promise<void>((resolve, reject) => {
    launch.call(
      platform.application,
      control,
      cursorPlayerId,
      resolve,
      () =>
        reject(
          new Error(
            "CineSphere Cursor could not open. Install the companion on this TV, then try again.",
          ),
        ),
      { onsuccess: () => {}, onfailure: () => {} },
    );
  });
}
