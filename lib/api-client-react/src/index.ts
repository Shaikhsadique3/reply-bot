export * from "./generated/api";
export * from "./generated/api.schemas";
export { setBaseUrl, setAuthTokenGetter } from "./custom-fetch";
export type { AuthTokenGetter } from "./custom-fetch";

import { useMutation } from "@tanstack/react-query";
import { customFetch } from "./custom-fetch";

export function useImportToken() {
  return useMutation({
    mutationFn: async (authToken: string) => {
      return customFetch<{ success: boolean; message: string }>(
        "/api/automation/import-token",
        {
          method: "POST",
          body: JSON.stringify({ authToken }),
          headers: { "Content-Type": "application/json" },
        }
      );
    },
  });
}
