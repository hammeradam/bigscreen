import { Smartphone } from "lucide-react";
import { Button } from "../../components/UI";
import { usePhoneRemote } from "./PhoneRemoteProvider";

export function PhoneConnectButton() {
  const { status, direct, enabled, openDialog } = usePhoneRemote();
  if (!direct || !enabled) return null;
  const count = status?.phones?.length ?? (status?.paired ? 1 : 0);
  return (
    <Button id="phone-connect" onClick={openDialog}>
      <Smartphone size={20} />
      {count === 0
        ? "Connect phone"
        : count === 1
          ? "Phone connected"
          : `${count} phones connected`}
    </Button>
  );
}
