import { createClient, type BackendClient } from "@aws-amplifygen3/backend-client-js";

// AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY are injected by AWS Amplify at build
// time (and by `aws amplifygen3 local run` locally). Both are safe to expose to the browser.
const url = process.env.AMPLIFY_BACKEND_URL;
const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;

/** True when the app was built with an AWS Amplify backend attached. */
export const cloudEnabled = Boolean(url && key);

let client: BackendClient | undefined;

export function backend(): BackendClient {
  if (!url || !key) throw new Error("AWS Amplify backend is not configured.");
  client ??= createClient(url, key);
  return client;
}
