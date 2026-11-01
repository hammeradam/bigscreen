import React from "react";
import { createRoot } from "react-dom/client";
import { createStore, useSelector } from "@tanstack/react-store";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { AppProviders } from "../../../src/app/AppProviders";
const store = createStore({ count: 0 });
const schema = z.object({ label: z.string() });
function Probe() {
  const count = useSelector(store, (s) => s.count);
  const client = useQueryClient();
  const result = useQuery({
    queryKey: ["catalog", "probe"],
    queryFn: async () => schema.parse({ label: "validated" }).label,
  });
  useQuery({
    queryKey: ["catalog", "pending"],
    queryFn: ({ signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => {
          document.body.dataset.aborted = "true";
          reject(new Error("cancelled"));
        });
      }),
  });
  return (
    <>
      <p>
        {result.data} {count}
      </p>
      <button onClick={() => store.setState((s) => ({ count: s.count + 1 }))}>
        Increment
      </button>
      <button
        onClick={() =>
          client.cancelQueries({ queryKey: ["catalog", "pending"] })
        }
      >
        Cancel
      </button>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <AppProviders>
    <Probe />
  </AppProviders>,
);
