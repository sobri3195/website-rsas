/** Hook React untuk status koneksi/izin Neon, ikut berubah saat gagal. */

import { useSyncExternalStore } from "react";
import { getStatus, subscribeStatus } from "./neon";

export function useBackendStatus() {
  return useSyncExternalStore(subscribeStatus, getStatus, getStatus);
}
