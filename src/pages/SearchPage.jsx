/**
 * Halaman /cari — padanan app/Views/pages/cari.php.
 *
 * Rute ini tidak terdaftar di situs PHP (404), tetapi tautan "Lihat semua hasil"
 * pada overlay pencarian mengarah ke sini, jadi hasilnya dihitung di klien dari
 * indeks konten yang sama.
 */

import { useMemo } from "react";
import { searchSite } from "../lib/content";

export default function SearchPage({ query }) {
  const term = (query || "").trim();
  const result = useMemo(() => searchSite(term, 12), [term]);
  const ready = term.length >= 2;

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <p className="kicker">PENCARIAN</p>
          <h1>Cari di situs RSAU</h1>
          <p className="lead">Layanan, dokter, berita, promo, dan tarif — dalam satu halaman.</p>

          <form className="search-page-form" method="get" action="/cari" role="search">
            <label className="kicker" htmlFor="searchQ">
              KATA KUNCI
            </label>
            <div className="search-page-row">
              <input
                type="search"
                id="searchQ"
                name="q"
                defaultValue={query}
                placeholder="Contoh: IGD, jantung, radiologi, MCU"
                autoComplete="off"
                maxLength={80}
                required
              />
              <button className="btn btn-gold" type="submit">
                Cari
              </button>
            </div>
          </form>
        </div>
      </section>

      <section className="section">
        <div className="container">
          {!ready ? (
            <div className="card">
              <p className="kicker">SARAN</p>
              <p className="lead">
                Ketik minimal dua huruf, misalnya <strong>IGD</strong>, <strong>laboratorium</strong>,{" "}
                <strong>radiologi</strong>, atau <strong>MCU</strong>.
              </p>
              <p>
                <a className="btn btn-outline" href="/layanan">
                  Lihat semua layanan
                </a>{" "}
                <a className="btn btn-outline" href="/jadwal-dokter">
                  Jadwal dokter
                </a>
              </p>
            </div>
          ) : result.total === 0 ? (
            <div className="card">
              <p className="kicker">TIDAK ADA HASIL</p>
              <p>Tidak ada hasil untuk “{term}”. Coba kata kunci lain atau buka daftar layanan.</p>
            </div>
          ) : (
            <>
              <p className="lead">
                {result.total} halaman cocok dengan “{term}”.
              </p>
              {result.groups.map((group) => (
                <div key={group.label}>
                  <h2>{group.label}</h2>
                  <ul className="search-pages">
                    {group.items.map((item) => (
                      <li key={item.url}>
                        <a href={item.url}>{item.title}</a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </>
          )}
        </div>
      </section>
    </>
  );
}
