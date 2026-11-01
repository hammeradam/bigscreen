export const isDirectHost = () =>
  Boolean(document.querySelector('meta[name="cinesphere-direct"]'));
export const directProviderEvent = "cinesphere-direct-provider";
export async function launchDirectEdition() {
  const platform = window.tizen;
  const Control = platform?.ApplicationControl;
  const application = platform?.application;
  if (!application?.launchAppControl || !Control)
    throw new Error(
      "Install CineSphere Direct on your Tizen 9 or newer TV to connect a phone.",
    );
  const control = new Control(
    "http://tizen.org/appcontrol/operation/view",
    "cinesphere-direct://home",
    null,
    null,
    null,
    "GROUP",
  );
  await new Promise<void>((resolve, reject) =>
    application.launchAppControl!(
      control,
      "org.cinesphere.direct",
      resolve,
      () =>
        reject(
          new Error(
            "CineSphere Direct could not open. Install the Direct edition on this TV.",
          ),
        ),
      { onsuccess: () => {}, onfailure: () => {} },
    ),
  );
}
