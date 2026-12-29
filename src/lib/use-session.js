/** Hook React untuk membaca sesi login pegawai dan ikut berubah saat berubah. */

import { useSyncExternalStore } from "react";
import { getSession, subscribe } from "./auth";

export function useSession() {
  return useSyncExternalStore(subscribe, getSession, () => null);
}
