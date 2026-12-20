import { useSyncExternalStore } from "react";

const PHONE = "(max-width: 700px)";

function subscribe(notify: () => void): () => void {
  const media = window.matchMedia(PHONE);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

/** True on a phone-sized viewport. Mats pick their window set from it when they mount. */
export function useIsPhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PHONE).matches,
    () => false,
  );
}
