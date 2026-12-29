/** Bar identitas pegawai di atas modul: akun aktif, status database, tombol keluar. */

import { signOut } from "../lib/auth";
import { clearCache } from "../lib/modules-store";
import { useSession } from "../lib/use-session";
import { useBackendStatus } from "../lib/use-backend";
import { describeBackend } from "../lib/backend-state";

const ROLE_LABEL = { admin: "admin", sdm: "SDM", komite_mutu: "Komite Mutu" };

export default function SessionBar() {
  const user = useSession()?.user;
  const db = describeBackend(useBackendStatus());

  return (
    <div className="auth-bar">
      <div className="container auth-bar-inner">
        {user ? (
          <>
            <p>
              Masuk sebagai <strong>{user.name}</strong>
              {user.nrp ? ` · NRP ${user.nrp}` : ""}
              {user.unit ? ` · ${user.unit}` : ""}
              {user.isAdmin ? ` · ${ROLE_LABEL[user.role] || user.role}` : ""}
            </p>
            <button
              type="button"
              className="auth-link"
              title="Keluar dan hapus riwayat modul di perangkat ini (data tetap tersimpan di Neon)"
              onClick={async () => {
                clearCache();
                await signOut();
              }}
            >
              Keluar
            </button>
          </>
        ) : (
          <>
            <p>Belum masuk — modul internal memerlukan akun pegawai.</p>
            <a className="auth-link" href="/masuk">
              Masuk
            </a>
          </>
        )}

        <span className={`db-status db-${db.state}`} title={db.detail}>
          <span aria-hidden="true" className="db-dot" />
          {db.label}
        </span>
      </div>
    </div>
  );
}
