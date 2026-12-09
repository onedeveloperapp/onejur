// Next 16's hook for a failed request (C21): the route or the action and the failure's code go to ops.alerts; nothing
// of the request's content. Counting never breaks the response.
import type { Instrumentation } from "next";

export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { countFailure } = await import("./infra/alerts.ts");
    await countFailure(`${context.routeType}:${context.routePath}`, error);
  } catch {
    // Counting never breaks the response.
  }
};
