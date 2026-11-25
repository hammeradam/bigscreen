import { createRoot } from "react-dom/client";
import { PhoneRecovery } from "../../../src/phone/PhoneRecovery";
window.addEventListener("beforeunload", () =>
  sessionStorage.setItem("recovered", "yes"),
);
function Content() {
  if (!sessionStorage.getItem("recovered")) {
    throw Error("fixture render failure");
  }
  return <button>Remote ready</button>;
}
createRoot(document.getElementById("root")!).render(
  <PhoneRecovery>
    <Content />
  </PhoneRecovery>,
);
