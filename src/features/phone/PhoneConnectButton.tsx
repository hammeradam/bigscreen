import { Smartphone } from "lucide-react";
import { Button } from "../../components/UI";
import { usePhoneRemote } from "./PhoneRemoteProvider";
export function PhoneConnectButton() {
  const { status, direct, enabled, openDialog } = usePhoneRemote();
  if (!direct || !enabled) return null;
  return (
    <Button id="phone-connect" onClick={openDialog}>
      <Smartphone size={20} />
      {status?.paired ? "Phone connected" : "Connect phone"}
    </Button>
  );
}
