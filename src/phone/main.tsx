import { createRoot } from "react-dom/client";
import App from "./App";
import { PhoneRecovery } from "./PhoneRecovery";
import "./phone.css";

createRoot(document.getElementById("root")!).render(
  <PhoneRecovery>
    <App />
  </PhoneRecovery>,
);
