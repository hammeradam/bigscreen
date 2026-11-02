import { Smartphone } from "lucide-react";
import { Button } from "../../components/UI";
import { directRequest } from "../../platform/directTransport";
import { usePhoneRemote } from "./PhoneRemoteProvider";

export function PhoneConnectButton() {
  const { status, direct, enabled, openDialog } = usePhoneRemote();
  if (!direct || !enabled) return null;
  const paired = Boolean(status?.paired);
  return (
    <>
      <Button id="phone-connect" onClick={openDialog}>
        <Smartphone size={20} />
        {paired ? "Phone connected" : "Connect phone"}
      </Button>
      {paired && (
        <>
          <Button
            id="phone-forget"
            onClick={() =>
              void directRequest(
                "/tv/disconnect",
                {},
                { timeoutMs: 2000 },
              ).catch(() => {})
            }
          >
            Forget phone
          </Button>
          <small>
            A remembered phone keeps access until forgotten. This connection is
            unencrypted local HTTP.
          </small>
        </>
      )}
    </>
  );
}
