/* =========================================================
   RSAU Abdulrachman Saleh — front-end interactions
   Semua skrip di file eksternal ini (CSP: script-src 'self')
   ========================================================= */
(function () {
    'use strict';

    /* ---------- Header shrink ---------- */
    var header = document.getElementById('siteHeader');
    function onScroll() {
        if (!header) return;
        header.classList.toggle('scrolled', window.scrollY > 10);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    /* ---------- Mobile menu ---------- */
    var menuBtn = document.getElementById('menuToggle');
    var menu = document.getElementById('mobileMenu');
    if (menuBtn && menu) {
        menuBtn.addEventListener('click', function () {
            var open = !menu.hasAttribute('hidden');
            if (open) {
                menu.setAttribute('hidden', '');
                menuBtn.setAttribute('aria-expanded', 'false');
                menuBtn.setAttribute('aria-label', 'Buka menu');
            } else {
                menu.removeAttribute('hidden');
                menuBtn.setAttribute('aria-expanded', 'true');
                menuBtn.setAttribute('aria-label', 'Tutup menu');
            }
        });
    }

    /* ---------- Search overlay (Ctrl+K) ---------- */
    var searchToggle = document.getElementById('searchToggle');
    var searchOverlay = document.getElementById('searchOverlay');
    var searchInput = document.getElementById('searchInput');
    var searchResults = document.getElementById('searchResults');

    // Indeks statis klien (route + label)
    var INDEX = [
        { t: 'Beranda', u: '/', k: 'Halaman' },
        { t: 'Profil Rumah Sakit', u: '/profil', k: 'Halaman' },
        { t: 'Layanan', u: '/layanan', k: 'Halaman' },
        { t: 'Direktori Dokter', u: '/dokter', k: 'Halaman' },
        { t: 'Jadwal Dokter', u: '/jadwal-dokter', k: 'Halaman' },
        { t: 'Tarif Layanan', u: '/tarif', k: 'Halaman' },
        { t: 'Estimasi Biaya', u: '/estimasi-biaya', k: 'Layanan' },
        { t: 'Berita & Pengumuman', u: '/berita', k: 'Halaman' },
        { t: 'Galeri', u: '/galeri', k: 'Halaman' },
        { t: 'Mutu & Keselamatan Pasien', u: '/mutu', k: 'Halaman' },
        { t: 'Karier', u: '/karier', k: 'Halaman' },
        { t: 'Unduhan', u: '/unduhan', k: 'Halaman' },
        { t: 'Kontak & Lokasi', u: '/kontak', k: 'Halaman' },
        { t: 'Pendaftaran Online', u: '/daftar', k: 'Layanan' },
        { t: 'Cek Tiket Antrean', u: '/tiket', k: 'Layanan' },
        { t: 'Reschedule Kunjungan', u: '/reschedule', k: 'Layanan' },
        { t: 'Riwayat Kunjungan', u: '/riwayat', k: 'Layanan' },
        { t: 'Pengaduan & Saran', u: '/pengaduan', k: 'Layanan' },
        { t: 'Poliklinik Umum & Spesialis', u: '/layanan/poliklinik-umum-spesialis', k: 'Layanan' },
        { t: 'Rawat Inap', u: '/layanan/rawat-inap', k: 'Layanan' },
        { t: 'Instalasi Gawat Darurat (IGD)', u: '/layanan/igd', k: 'Layanan' },
        { t: 'Laboratorium', u: '/layanan/laboratorium', k: 'Layanan' },
        { t: 'Radiologi', u: '/layanan/radiologi', k: 'Layanan' },
        { t: 'Farmasi', u: '/layanan/farmasi', k: 'Layanan' },
        { t: 'Instalasi Gizi', u: '/layanan/instalasi-gizi', k: 'Layanan' },
        { t: 'Medical Check-Up', u: '/layanan/medical-checkup', k: 'Layanan' },
        { t: 'Fisioterapi', u: '/layanan/fisioterapi', k: 'Layanan' },
        { t: 'Klinik Kesehatan Jiwa', u: '/layanan/klinik-jiwa', k: 'Layanan' }
    ];

    function openSearch() {
        if (!searchOverlay) return;
        searchOverlay.removeAttribute('hidden');
        if (searchInput) { searchInput.value = ''; searchInput.focus(); }
        renderResults('');
    }
    function closeSearch() {
        if (searchOverlay) searchOverlay.setAttribute('hidden', '');
    }
    // Saat kosong: pintasan halaman. Saat mengetik (>=2 huruf): hasil nyata dari
    // /api/cari yang mencakup layanan, dokter, berita, promo, dan tarif.
    // Indeks statis tetap dipakai sebagai cadangan bila jaringan gagal.
    var searchTimer = null;
    var searchSeq = 0;

    function shortcuts(q) {
        var term = (q || '').toLowerCase();
        var hits = term
            ? INDEX.filter(function (it) { return it.t.toLowerCase().indexOf(term) !== -1; })
            : INDEX;
        return hits.slice(0, 8);
    }

    function renderShortcuts(q) {
        if (!searchResults) return;
        var hits = shortcuts(q);
        if (!hits.length) {
            searchResults.innerHTML = '<li class="search-empty">Tidak ada hasil untuk "' + escapeHtml(q) + '"</li>';
            return;
        }
        searchResults.innerHTML = hits.map(function (it) {
            return '<li><a href="' + it.u + '"><span>' + escapeHtml(it.t) + '</span><span class="sr-kind">' + it.k + '</span></a></li>';
        }).join('');
    }

    function renderResults(q) {
        if (!searchResults) return;
        q = (q || '').trim();
        if (q.length < 2) {
            renderShortcuts(q);
            return;
        }

        var seq = ++searchSeq;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () {
            fetch('/api/cari?q=' + encodeURIComponent(q) + '&limit=4', { headers: { Accept: 'application/json' } })
                .then(function (r) {
                    if (!r.ok) throw new Error('HTTP ' + r.status);
                    return r.json();
                })
                .then(function (data) {
                    if (seq !== searchSeq || !data || !data.ok || !data.ready) return;
                    var rows = [];
                    (data.groups || []).forEach(function (g) {
                        (g.items || []).forEach(function (it) {
                            rows.push('<li><a href="' + escapeHtml(it.url) + '"><span>' + escapeHtml(it.title) + '</span><span class="sr-kind">' + escapeHtml(g.label) + '</span></a></li>');
                        });
                    });
                    if (!rows.length) {
                        renderShortcuts(q);
                        return;
                    }
                    rows.push('<li class="search-all"><a href="/cari?q=' + encodeURIComponent(q) + '"><span>Lihat semua ' + Number(data.total || 0) + ' hasil</span><span class="sr-kind">Cari</span></a></li>');
                    searchResults.innerHTML = rows.join('');
                })
                .catch(function () {
                    if (seq === searchSeq) renderShortcuts(q);
                });
        }, 180);
    }
    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    if (searchToggle) searchToggle.addEventListener('click', openSearch);
    if (searchOverlay) {
        searchOverlay.addEventListener('click', function (e) {
            if (e.target === searchOverlay) closeSearch();
        });
    }
    if (searchInput) {
        searchInput.addEventListener('input', function () { renderResults(searchInput.value); });
        searchInput.addEventListener('keydown', function (e) {
            if (e.key !== 'Enter') return;
            var term = (searchInput.value || '').trim();
            if (term.length >= 2) {
                window.location.href = '/cari?q=' + encodeURIComponent(term);
            }
        });
    }
    document.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            openSearch();
        }
        if (e.key === 'Escape') closeSearch();
    });

    /* ---------- Saran instan pada halaman /cari ---------- */
    // Memakai /api/cari yang sama dengan overlay header, tetapi dikelompokkan
    // per kategori dan bisa dipilih lewat keyboard (↑ ↓ Enter Esc).
    var pageSearchInput = document.getElementById('searchQ');
    var pageSearchPanel = document.getElementById('searchSuggest');
    var pageSearchForm = pageSearchInput ? pageSearchInput.closest('form') : null;

    if (pageSearchInput && pageSearchPanel && pageSearchForm) {
        var suggestTimer = null;
        var suggestSeq = 0;
        var suggestActive = -1;

        function closeSuggest() {
            pageSearchPanel.hidden = true;
            pageSearchPanel.innerHTML = '';
            pageSearchInput.setAttribute('aria-expanded', 'false');
            pageSearchInput.removeAttribute('aria-activedescendant');
            suggestActive = -1;
        }

        function suggestOptions() {
            return pageSearchPanel.querySelectorAll('.suggest-item');
        }

        // Tandai kata kunci di teks yang sudah di-escape agar aman dari HTML.
        function markMatches(text, q) {
            var safe = escapeHtml(text);
            var terms = (q || '').trim().split(/\s+/).filter(function (t) { return t.length > 0; });
            if (!terms.length) return safe;
            terms.sort(function (a, b) { return b.length - a.length; });
            var pattern = new RegExp('(' + terms.map(function (t) {
                return escapeHtml(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            }).join('|') + ')', 'gi');
            return safe.replace(pattern, '<mark>$1</mark>');
        }

        function renderSuggest(data, q) {
            var html = [];
            var index = 0;
            (data.groups || []).forEach(function (g) {
                var items = g.items || [];
                if (!items.length) return;
                html.push('<p class="suggest-group" role="presentation">' + escapeHtml(g.label)
                    + ' <span class="n">' + Number(g.count || 0) + '</span></p>');
                items.forEach(function (it) {
                    html.push('<a class="suggest-item" role="option" id="suggestOpt' + index + '"'
                        + ' aria-selected="false" tabindex="-1" href="' + escapeHtml(it.url) + '">'
                        + '<span class="suggest-title">' + markMatches(it.title, q) + '</span>'
                        + '<span class="suggest-meta">' + escapeHtml(it.meta) + '</span></a>');
                    index += 1;
                });
            });
            if (!index) { closeSuggest(); return; }
            html.push('<a class="suggest-all" href="/cari?q=' + encodeURIComponent(q) + '">'
                + '<span>Lihat semua ' + Number(data.total || 0) + ' hasil</span><span>Enter ↵</span></a>');
            pageSearchPanel.innerHTML = html.join('');
            pageSearchPanel.hidden = false;
            pageSearchInput.setAttribute('aria-expanded', 'true');
            suggestActive = -1;
        }

        // Kueri tanpa hasil: tawarkan perbaikan ejaan sebagai satu-satunya item.
        function renderDidYouMean(fix, q) {
            var url = '/cari?q=' + encodeURIComponent(fix.q);
            pageSearchPanel.innerHTML = '<p class="suggest-group" role="presentation">Mungkin maksud Anda</p>'
                + '<a class="suggest-item suggest-fix" role="option" id="suggestOpt0" aria-selected="false"'
                + ' tabindex="-1" href="' + escapeHtml(url) + '">'
                + '<span class="suggest-title">' + markMatches(fix.q, q) + '</span>'
                + '<span class="suggest-meta">' + Number(fix.total || 0) + ' hasil</span></a>';
            pageSearchPanel.hidden = false;
            pageSearchInput.setAttribute('aria-expanded', 'true');
            suggestActive = -1;
        }

        function fetchSuggest(q) {
            var seq = ++suggestSeq;
            fetch('/api/cari?q=' + encodeURIComponent(q) + '&limit=4', { headers: { Accept: 'application/json' } })
                .then(function (r) {
                    if (!r.ok) throw new Error('HTTP ' + r.status);
                    return r.json();
                })
                .then(function (data) {
                    if (seq !== suggestSeq || !data || !data.ok) return;
                    if (!data.ready) { closeSuggest(); return; }
                    if (!data.total) {
                        var fixes = data.didYouMean || [];
                        if (fixes.length) { renderDidYouMean(fixes[0], q); } else { closeSuggest(); }
                        return;
                    }
                    renderSuggest(data, q);
                })
                .catch(function () {
                    if (seq === suggestSeq) closeSuggest();
                });
        }

        function moveSuggest(delta) {
            var opts = suggestOptions();
            if (!opts.length) return;
            if (suggestActive < 0) {
                suggestActive = delta > 0 ? 0 : opts.length - 1;
            } else {
                suggestActive = (suggestActive + delta + opts.length) % opts.length;
            }
            for (var i = 0; i < opts.length; i += 1) {
                opts[i].setAttribute('aria-selected', i === suggestActive ? 'true' : 'false');
            }
            pageSearchInput.setAttribute('aria-activedescendant', 'suggestOpt' + suggestActive);
            if (opts[suggestActive].scrollIntoView) {
                opts[suggestActive].scrollIntoView({ block: 'nearest' });
            }
        }

        pageSearchInput.addEventListener('input', function () {
            var q = (pageSearchInput.value || '').trim();
            clearTimeout(suggestTimer);
            if (q.length < 2) {
                suggestSeq += 1;
                closeSuggest();
                return;
            }
            suggestTimer = setTimeout(function () { fetchSuggest(q); }, 200);
        });

        pageSearchInput.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                moveSuggest(1);
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                moveSuggest(-1);
            } else if (e.key === 'Enter') {
                var active = suggestActive >= 0 ? suggestOptions()[suggestActive] : null;
                if (active) {
                    e.preventDefault();
                    window.location.href = active.getAttribute('href');
                }
            } else if (e.key === 'Escape') {
                closeSuggest();
            }
        });

        pageSearchInput.addEventListener('focus', function () {
            var q = (pageSearchInput.value || '').trim();
            if (q.length >= 2 && pageSearchPanel.hidden) fetchSuggest(q);
        });

        pageSearchForm.addEventListener('submit', function () { closeSuggest(); });

        document.addEventListener('click', function (e) {
            if (pageSearchPanel.hidden) return;
            if (e.target === pageSearchInput || pageSearchPanel.contains(e.target)) return;
            closeSuggest();
        });
    }

    /* ---------- Sidebar admin (layar kecil) ---------- */
    var adminToggle = document.getElementById('adminSideToggle');
    var adminSide = document.getElementById('adminSide');
    if (adminToggle && adminSide) {
        adminToggle.addEventListener('click', function () {
            var open = adminSide.classList.toggle('open');
            adminToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        });
    }

    /* ---------- Flash close ---------- */
    document.querySelectorAll('.flash-close').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var f = btn.closest('.flash');
            if (f) {
                f.style.transition = 'opacity .3s, transform .3s';
                f.style.opacity = '0';
                f.style.transform = 'translate(-50%, -12px)';
                setTimeout(function () { f.remove(); }, 300);
            }
        });
    });

    /* ---------- Reveal on scroll ---------- */
    var revealEls = document.querySelectorAll('.reveal');
    if ('IntersectionObserver' in window && revealEls.length) {
        var io = new IntersectionObserver(function (entries) {
            entries.forEach(function (en) {
                if (en.isIntersecting) {
                    en.target.classList.add('is-visible');
                    io.unobserve(en.target);
                }
            });
        }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
        revealEls.forEach(function (el) { io.observe(el); });
    } else {
        revealEls.forEach(function (el) { el.classList.add('is-visible'); });
    }

    /* ---------- Animated counters ---------- */
    // Pengguna yang meminta pengurangan animasi langsung melihat angka akhir.
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var counters = document.querySelectorAll('[data-count]');
    if (counters.length && reduceMotion) {
        counters.forEach(function (el) {
            el.textContent = parseInt(el.getAttribute('data-count'), 10) || 0;
        });
    } else if (counters.length && 'IntersectionObserver' in window) {
        // Angka dimulai dari 0 sejak halaman dimuat agar kenaikan selalu terlihat.
        counters.forEach(function (el) { el.textContent = '0'; });

        // Status animasi per elemen: hitungan diulang setiap kartu masuk viewport lagi.
        var counterState = new WeakMap();
        var cio = new IntersectionObserver(function (entries) {
            // Jeda bergiliran dihitung per kelompok yang masuk bersamaan.
            var batchDelay = 200;
            entries.forEach(function (en) {
                var el = en.target;
                var state = counterState.get(el);
                if (!state) {
                    state = { raf: 0, timer: 0 };
                    counterState.set(el, state);
                }

                // Hentikan animasi yang masih berjalan sebelum memulai ulang.
                if (state.timer) {
                    window.clearTimeout(state.timer);
                    state.timer = 0;
                }
                if (state.raf) {
                    window.cancelAnimationFrame(state.raf);
                    state.raf = 0;
                }

                if (!en.isIntersecting) {
                    // Keluar viewport: kembalikan ke 0 agar putaran berikutnya terlihat.
                    el.classList.remove('count-done');
                    el.textContent = '0';
                    return;
                }

                var target = parseInt(el.getAttribute('data-count'), 10) || 0;
                // Durasi bisa diatur per elemen; jeda kecil membuat angka bergiliran.
                var dur = parseInt(el.getAttribute('data-count-duration'), 10) || 1200;
                var delay = batchDelay;
                batchDelay += 160;
                el.classList.remove('count-done');
                el.textContent = '0';
                state.timer = window.setTimeout(function () {
                    state.timer = 0;
                    var start = performance.now();
                    function step(now) {
                        var p = Math.min(1, (now - start) / dur);
                        var eased = 1 - Math.pow(1 - p, 3);
                        el.textContent = Math.round(target * eased);
                        if (p < 1) {
                            state.raf = requestAnimationFrame(step);
                        } else {
                            state.raf = 0;
                            el.classList.add('count-done');
                        }
                    }
                    state.raf = requestAnimationFrame(step);
                }, delay);
            });
        }, { threshold: 0.5 });
        counters.forEach(function (el) { cio.observe(el); });
    } else {
        counters.forEach(function (el) {
            el.textContent = parseInt(el.getAttribute('data-count'), 10) || 0;
        });
    }

    /* ---------- Tombol cetak (laporan PPI) ---------- */
    document.querySelectorAll('[data-print]').forEach(function (btn) {
        btn.addEventListener('click', function () { window.print(); });
    });

    /* ---------- Konfirmasi aksi destruktif ---------- */
    document.querySelectorAll('form[data-confirm]').forEach(function (form) {
        form.addEventListener('submit', function (e) {
            if (!window.confirm(form.getAttribute('data-confirm'))) {
                e.preventDefault();
            }
        });
    });

    /* ---------- Client-side validation aksen ---------- */
    document.querySelectorAll('.form-card').forEach(function (form) {
        form.addEventListener('submit', function (e) {
            var ok = true;
            form.querySelectorAll('[required]').forEach(function (field) {
                var valid = field.checkValidity();
                field.setAttribute('aria-invalid', valid ? 'false' : 'true');
                if (!valid) ok = false;
            });
            if (!ok) {
                e.preventDefault();
                var first = form.querySelector('[aria-invalid="true"]');
                if (first) first.focus();
            }
        });
    });



    /* ---------- Tiket: auto-lookup saat kode dari URL ---------- */
    // (dilayani server-side lewat ?code=)



    // Tombol salin caption sosial (admin panel promo).
    document.querySelectorAll('.copy-btn[data-copy-target]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var targetId = btn.getAttribute('data-copy-target');
            var src = document.getElementById(targetId);
            if (!src) return;
            var text = src.value || src.textContent || '';
            var label = btn.getAttribute('data-label') || 'Salin';
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).then(function () {
                    btn.textContent = 'Tersalin';
                    setTimeout(function () { btn.textContent = label; }, 1600);
                }).catch(function () { /* browser lama: pilih manual */ });
            }
        });
    });

    /* ---------- Kalkulator estimasi biaya & penjamin ---------- */
    // Angka awal dirender server (tetap jalan tanpa JS); blok ini hanya
    // menghitung ulang saat pilihan berubah agar tidak perlu memuat halaman.
    (function initCostEstimator() {
        var form = document.getElementById('costEstimator');
        if (!form) return;

        var result = document.getElementById('estResult');
        var empty = document.getElementById('estEmpty');
        var els = {
            total: document.getElementById('estTotal'),
            covered: document.getElementById('estCovered'),
            self: document.getElementById('estSelf'),
            payerLabel: document.getElementById('estPayerLabel'),
            payerNote: document.getElementById('estPayerNote'),
            lines: document.getElementById('estLines'),
            copy: document.getElementById('estCopy'),
            wa: document.getElementById('estWa')
        };
        if (!result || !empty || !els.total || !els.lines) return;

        var buffer = parseInt(form.getAttribute('data-buffer'), 10);
        if (isNaN(buffer) || buffer < 0) buffer = 25;
        var waNumber = (form.getAttribute('data-wa') || '').replace(/\D/g, '');
        var money = new Intl.NumberFormat('id-ID');
        var lastState = null;

        function rupiah(value) {
            return 'Rp ' + money.format(Math.round(value));
        }

        function payerInput() {
            return form.querySelector('input[name="penjamin"]:checked') || form.querySelector('input[name="penjamin"]');
        }

        function selectedLines() {
            var payer = payerInput();
            var mode = payer ? payer.value : 'umum';
            var lines = [];
            form.querySelectorAll('.est-item').forEach(function (row) {
                var check = row.querySelector('.est-check');
                if (!check || !check.checked) return;
                var qtyField = row.querySelector('.est-qty-input');
                var qty = parseInt(qtyField && qtyField.value, 10);
                if (isNaN(qty) || qty < 1) qty = 1;
                if (qty > 30) qty = 30;

                var percent = 0;
                if (mode === 'bpjs') percent = parseInt(row.getAttribute('data-bpjs'), 10) || 0;
                if (mode === 'asuransi') percent = parseInt(row.getAttribute('data-ins'), 10) || 0;

                var price = parseInt(row.getAttribute('data-price'), 10) || 0;
                var subtotal = price * qty;
                var covered = Math.round(subtotal * percent / 100);
                lines.push({
                    name: row.getAttribute('data-name') || '',
                    qty: qty,
                    subtotal: subtotal,
                    percent: percent,
                    self: Math.max(0, subtotal - covered),
                    paying: mode !== 'umum'
                });
            });
            return lines;
        }

        function statusText(line) {
            if (!line.paying) return 'Bayar sendiri';
            if (line.percent >= 100) return 'Ditanggung';
            if (line.percent <= 0) return 'Tidak ditanggung';
            return 'Ditanggung ' + line.percent + '%';
        }

        function waText(state) {
            var text = 'Halo RSAU, saya ingin menanyakan estimasi biaya:';
            state.lines.forEach(function (line) {
                text += '\n- ' + line.name + (line.qty > 1 ? ' x' + line.qty : '') + ': ' + rupiah(line.subtotal);
            });
            text += '\nPenjamin: ' + state.payerLabel;
            text += '\nPerkiraan biaya sendiri: ' + state.selfText;
            return text;
        }

        function render() {
            form.querySelectorAll('.est-item').forEach(function (row) {
                var check = row.querySelector('.est-check');
                var qtyField = row.querySelector('.est-qty-input');
                if (!check) return;
                row.classList.toggle('is-selected', check.checked);
                if (qtyField) qtyField.disabled = !check.checked;
            });

            var lines = selectedLines();
            var has = lines.length > 0;
            empty.hidden = has;
            result.hidden = !has;
            if (!has) {
                lastState = null;
                return;
            }

            var total = 0;
            var covered = 0;
            lines.forEach(function (line) {
                total += line.subtotal;
                covered += line.subtotal - line.self;
            });
            var self = Math.max(0, total - covered);
            var high = self + Math.round(self * buffer / 100);
            var selfText = high === self ? rupiah(self) : rupiah(self) + ' – ' + rupiah(high);

            var payer = payerInput();
            var payerLabel = payer ? payer.getAttribute('data-label') : '';
            els.total.textContent = rupiah(total);
            els.covered.textContent = covered > 0 ? '− ' + rupiah(covered) : '—';
            els.self.textContent = selfText;
            if (els.payerLabel) els.payerLabel.textContent = payerLabel;
            if (els.payerNote && payer) els.payerNote.textContent = payer.getAttribute('data-note') || '';

            els.lines.textContent = '';
            lines.forEach(function (line) {
                var li = document.createElement('li');
                var name = document.createElement('span');
                name.className = 'est-line-name';
                name.textContent = line.name + (line.qty > 1 ? ' × ' + line.qty : '');
                var meta = document.createElement('span');
                meta.className = 'est-line-meta';
                var amount = document.createElement('span');
                amount.textContent = rupiah(line.subtotal);
                var status = document.createElement('span');
                status.className = 'est-line-status';
                status.textContent = statusText(line);
                meta.appendChild(amount);
                meta.appendChild(status);
                li.appendChild(name);
                li.appendChild(meta);
                els.lines.appendChild(li);
            });

            lastState = {
                lines: lines,
                payerLabel: payerLabel,
                selfText: selfText
            };
            if (els.wa) {
                els.wa.href = 'https://wa.me/' + waNumber + '?text=' + encodeURIComponent(waText(lastState));
            }
        }

        form.addEventListener('change', function (e) {
            var t = e.target;
            if (t && (t.classList.contains('est-check') || t.classList.contains('est-qty-input') || t.name === 'penjamin')) {
                render();
            }
        });
        form.addEventListener('input', function (e) {
            if (e.target && e.target.classList.contains('est-qty-input')) render();
        });

        if (els.copy) {
            els.copy.addEventListener('click', function () {
                if (!lastState || !navigator.clipboard || !navigator.clipboard.writeText) return;
                var text = 'Estimasi biaya RSAU (indikatif)\n' + waText(lastState) +
                    '\nRentang mencakup obat, BMHP, dan tindakan tambahan. Bukan penawaran resmi.';
                navigator.clipboard.writeText(text).then(function () {
                    els.copy.textContent = 'Tersalin';
                    setTimeout(function () { els.copy.textContent = 'Salin ringkasan'; }, 1600);
                }).catch(function () { /* browser lama: salin manual */ });
            });
        }
    })();

    /* ---------- Tema (dark/light) & Bahasa (i18n) ---------- */
    var THEME_KEY = 'rsau_theme';
    var LANG_KEY = 'rsau_lang';
    var DEFAULT_LANG = 'id';
    var I18N = {
        id: {
            'nav:beranda': 'Beranda',
            'nav:profil': 'Profil',
            'nav:layanan': 'Layanan',
            'nav:status': 'Status Layanan',
            'nav:dokter': 'Dokter',
            'nav:jadwal': 'Jadwal Dokter',
            'nav:tarif': 'Tarif',
            'nav:estimasi': 'Estimasi Biaya',
            'nav:berita': 'Berita',
            'nav:galeri': 'Galeri',
            'nav:mutu': 'Mutu & Keselamatan',
            'nav:karier': 'Karier',
            'nav:unduhan': 'Unduhan',
            'nav:kontak': 'Kontak',
            'nav:daftar': 'Daftar Online',
            'nav:tiket': 'Cek Tiket',
            'nav:reschedule': 'Reschedule',
            'nav:riwayat': 'Riwayat',
            'nav:pengaduan': 'Pengaduan',
            'cta:daftar': 'Daftar Online',
            'theme:toggle': 'Ganti tema',
            'lang:pilih': 'Pilih bahasa',
            'lang:label': 'ID',
            'footer:brand-tag': 'TNI ANGKATAN UDARA',
            'footer:brand-name': 'RSAU Prof. dr. Abdulrachman Saleh',
            'footer:brand-desc': 'Rumah sakit TNI AU di Pancoran, Jakarta Selatan — layanan kesehatan bermutu bagi prajurit, keluarga, dan masyarakat umum.',
            'footer:nav': 'NAVIGASI',
            'footer:info': 'INFORMASI',
            'footer:newsletter-label': 'NEWSLETTER',
            'footer:newsletter-desc': 'Info kesehatan & jadwal terbaru langsung ke email.',
            'footer:email-placeholder': 'email@anda.com',
            'footer:subscribe': 'Berlangganan newsletter',
            'footer:copyright': 'Hak cipta dilindungi.',
            'footer:lokasi': 'Pancoran, Jakarta Selatan',
            'hero:badge': 'TNI ANGKATAN UDARA',
            'hero:subscribe': 'Daftar Online',
            'hero:layanan': 'Layanan',
            'hero:chip1': 'IGD 24 jam',
            'hero:chip2': 'BPJS Kesehatan & asuransi rekanan',
            'hero:chip3': '12 poliklinik spesialis',
            'hero:chip4': 'Medical Check-Up',
            'search:placeholder': 'Contoh: IGD, jantung, radiologi, MCU',
            'quick:igd': 'IGD',
            'quick:igd-sub': 'Kegawatdaruratan',
            'quick:schedule': 'Jadwal Dokter',
            'quick:schedule-sub': 'Cek praktik',
            'quick:register': 'Pendaftaran',
            'quick:register-sub': 'Alur pasien',
            'quick:tariff': 'Tarif',
            'quick:tariff-sub': 'Cari biaya',
            'quick:news': 'Berita',
            'quick:news-sub': 'Info terbaru',
            'quick:feedback': 'Pengaduan',
            'quick:feedback-sub': 'Kirim masukan'
        },
        en: {
            'nav:beranda': 'Home',
            'nav:profil': 'Profile',
            'nav:layanan': 'Services',
            'nav:status': 'Service Status',
            'nav:dokter': 'Doctors',
            'nav:jadwal': 'Doctor Schedule',
            'nav:tarif': 'Tariff',
            'nav:estimasi': 'Cost Estimate',
            'nav:berita': 'News',
            'nav:galeri': 'Gallery',
            'nav:mutu': 'Quality & Safety',
            'nav:karier': 'Careers',
            'nav:unduhan': 'Downloads',
            'nav:kontak': 'Contact',
            'nav:daftar': 'Register Online',
            'nav:tiket': 'Check Ticket',
            'nav:reschedule': 'Reschedule',
            'nav:riwayat': 'History',
            'nav:pengaduan': 'Complaints',
            'cta:daftar': 'Register Online',
            'theme:toggle': 'Toggle theme',
            'lang:pilih': 'Pick language',
            'lang:label': 'EN',
            'footer:brand-tag': 'AIR FORCE',
            'footer:brand-name': 'RSAU Prof. dr. Abdulrachman Saleh',
            'footer:brand-desc': 'An Air Force hospital in Pancoran, South Jakarta — quality healthcare for soldiers, families, and the public.',
            'footer:nav': 'NAVIGATION',
            'footer:info': 'INFO',
            'footer:newsletter-label': 'NEWSLETTER',
            'footer:newsletter-desc': 'Health info & latest schedule straight to your email.',
            'footer:email-placeholder': 'email@you.com',
            'footer:subscribe': 'Subscribe newsletter',
            'footer:copyright': 'All rights reserved.',
            'footer:lokasi': 'Pancoran, South Jakarta',
            'hero:badge': 'AIR FORCE',
            'hero:subscribe': 'Register Online',
            'hero:layanan': 'Layanan',
            'hero:chip1': '24-hour ER',
            'hero:chip2': 'BPJS & partner insurance',
            'hero:chip3': '12 specialist clinics',
            'hero:chip4': 'Medical Check-Up',
            'search:placeholder': 'e.g. ER, heart, radiology, MCU',
            'quick:igd': 'IGD',
            'quick:igd-sub': 'Emergency care',
            'quick:schedule': 'Doctor Schedule',
            'quick:schedule-sub': 'Check practice hours',
            'quick:register': 'Registration',
            'quick:register-sub': 'Patient flow',
            'quick:tariff': 'Tariff',
            'quick:tariff-sub': 'Find costs',
            'quick:news': 'News',
            'quick:news-sub': 'Latest info',
            'quick:feedback': 'Complaints',
            'quick:feedback-sub': 'Send feedback'
        },
        ms: {
            'nav:beranda': 'Utama',
            'nav:profil': 'Profil',
            'nav:layanan': 'Perkhidmatan',
            'nav:status': 'Status Perkhidmatan',
            'nav:dokter': 'Doktor',
            'nav:jadwal': 'Jadual Doktor',
            'nav:tarif': 'Tarif',
            'nav:estimasi': 'Anggaran Biaya',
            'nav:berita': 'Berita',
            'nav:galeri': 'Galeri',
            'nav:mutu': 'Kualiti & Keselamatan',
            'nav:karier': 'Kerjaya',
            'nav:unduhan': 'Muat Turun',
            'nav:kontak': 'Hubungi',
            'nav:daftar': 'Daftar Dalam Talian',
            'nav:tiket': 'Semak Tiket',
            'nav:reschedule': 'Tukar Jadual',
            'nav:riwayat': 'Sejarah',
            'nav:pengaduan': 'Aduan',
            'cta:daftar': 'Daftar Dalam Talian',
            'theme:toggle': 'Tukar tema',
            'lang:pilih': 'Pilih bahasa',
            'lang:label': 'MS',
            'footer:brand-tag': 'TNI UDARA',
            'footer:brand-name': 'RSAU Prof. dr. Abdulrachman Saleh',
            'footer:brand-desc': 'Hospital TNI AU di Pancoran, Jakarta Selatan — perkhidmatan kesihatan bermutu untuk tentera, keluarga, dan awam.',
            'footer:nav': 'PENJEJAK',
            'footer:info': 'MAKLUMAT',
            'footer:newsletter-label': 'NEWSLETTER',
            'footer:newsletter-desc': 'Maklumat kesihatan & jadual terkini terus ke emel.',
            'footer:email-placeholder': 'emel@anda.com',
            'footer:subscribe': 'Langgan newsletter',
            'footer:copyright': 'Hak cipta terpelihara.',
            'footer:lokasi': 'Pancoran, Jakarta Selatan',
            'hero:badge': 'TNI UDARA',
            'hero:subscribe': 'Daftar Dalam Talian',
            'hero:layanan': 'Perkhidmatan',
            'hero:chip1': 'Kecemasan 24 jam',
            'hero:chip2': 'BPJS & insurans rakan',
            'hero:chip3': '12 klinik pakar',
            'hero:chip4': 'Pemeriksaan Kesihatan',
            'search:placeholder': 'Contoh: kecemasan, jantung, radiologi, MCU',
            'quick:igd': 'Kecemasan',
            'quick:igd-sub': 'Rawatan kecemasan',
            'quick:schedule': 'Jadual Doktor',
            'quick:schedule-sub': 'Semak waktu praktik',
            'quick:register': 'Pendaftaran',
            'quick:register-sub': 'Aliran pesakit',
            'quick:tariff': 'Tarif',
            'quick:tariff-sub': 'Cari kos',
            'quick:news': 'Berita',
            'quick:news-sub': 'Maklumat terkini',
            'quick:feedback': 'Aduan',
            'quick:feedback-sub': 'Hantar maklum balas'
        },
        ja: {
            'nav:beranda': 'ホーム',
            'nav:profil': 'プロフィール',
            'nav:layanan': '診療科',
            'nav:status': '診療状況',
            'nav:dokter': '医師案内',
            'nav:jadwal': '医師の診療日程',
            'nav:tarif': '料金表',
            'nav:estimasi': '費用の目安',
            'nav:berita': 'お知らせ',
            'nav:galeri': 'ギャラリー',
            'nav:mutu': '質と患者安全',
            'nav:karier': '採用情報',
            'nav:unduhan': 'ダウンロード',
            'nav:kontak': 'お問い合わせ',
            'nav:daftar': 'オンライン予約',
            'nav:tiket': 'チケット確認',
            'nav:reschedule': '予約変更',
            'nav:riwayat': '受診履歴',
            'nav:pengaduan': 'ご意見・苦情',
            'cta:daftar': 'オンライン予約',
            'theme:toggle': 'テーマ切替',
            'lang:pilih': '言語を選ぶ',
            'lang:label': 'JA',
            'footer:brand-tag': 'インドネシア空軍',
            'footer:brand-name': 'RSAU Prof. dr. Abdulrachman Saleh',
            'footer:brand-desc': 'パンコランの空軍病院 — 軍人、ご家族、一般の方へ質の高い医療を。',
            'footer:nav': 'ナビゲーション',
            'footer:info': '情報',
            'footer:newsletter-label': 'ニュースレター',
            'footer:newsletter-desc': '健康情報・最新スケジュールをメールでお届けします。',
            'footer:email-placeholder': 'email@ Anda.com',
            'footer:subscribe': 'ニュースレター登録',
            'footer:copyright': '無断転載禁止。',
            'footer:lokasi': 'パンコラン、南ジャカルタ',
            'hero:badge': 'インドネシア空軍',
            'hero:subscribe': 'オンライン予約',
            'hero:layanan': '診療科',
            'hero:chip1': 'IGD 24時間',
            'hero:chip2': 'BPJS健康保険・提携保険',
            'hero:chip3': '専門外来12科',
            'hero:chip4': '人間ドック',
            'search:placeholder': '例: IGD、心臓、放射線、人間ドック',
            'quick:igd': 'IGD',
            'quick:igd-sub': '救急',
            'quick:schedule': '診療日程',
            'quick:schedule-sub': '診療確認',
            'quick:register': '予約登録',
            'quick:register-sub': '患者フロー',
            'quick:tariff': '料金表',
            'quick:tariff-sub': '料金検索',
            'quick:news': 'お知らせ',
            'quick:news-sub': '最新情報',
            'quick:feedback': 'ご意見・苦情',
            'quick:feedback-sub': 'ご意見送信'
        },
        ar: {
            'nav:beranda': 'الرئيسية',
            'nav:profil': 'الملف التعريفي',
            'nav:layanan': 'الخدمات',
            'nav:status': 'حالة الخدمة',
            'nav:dokter': 'الأطباء',
            'nav:jadwal': 'جداول الأطباء',
            'nav:tarif': 'الرسوم',
            'nav:estimasi': 'تقدير التكلفة',
            'nav:berita': 'الأخبار',
            'nav:galeri': 'المعرض',
            'nav:mutu': 'الجودة وسلامة المريض',
            'nav:karier': 'الوظائف',
            'nav:unduhan': 'التحميلات',
            'nav:kontak': 'اتصل بنا',
            'nav:daftar': 'التسجيل أونلاين',
            'nav:tiket': 'تدقيق التذكرة',
            'nav:reschedule': 'إعادة جدولة',
            'nav:riwayat': 'السجل الطبي',
            'nav:pengaduan': 'الشكاوى والاقتراحات',
            'cta:daftar': 'سجل أونلاين',
            'theme:toggle': 'تبديل الوضع',
            'lang:pilih': 'اختر اللغة',
            'lang:label': 'AR',
            'footer:brand-tag': 'سلاح الجو الوطني',
            'footer:brand-name': 'RSAU البروفيسور د. عبد الرحمن صالح',
            'footer:brand-desc': 'مستشفى سلاح الجو الوطني في Pancoran، جاكرتا الجنوبية — رعاية صحية بجودة لضباط الجيش وعائلاتهم والجمهور.',
            'footer:nav': 'التصفح',
            'footer:info': 'معلومات',
            'footer:newsletter-label': 'النشرة الإخبارية',
            'footer:newsletter-desc': 'معلومات صحية وجداول حديثة مباشرة على بريدك الإلكتروني.',
            'footer:email-placeholder': 'بريدك@الإلكتروني.com',
            'footer:subscribe': 'اشترك في النشرة',
            'footer:copyright': 'جميع الحقوق محفوظة.',
            'footer:lokasi': 'بانكوران، جاكرتا الجنوبية',
            'hero:badge': 'سلاح الجو الوطني',
            'hero:subscribe': 'سجل أونلاين',
            'hero:layanan': 'الخدمات',
            'hero:chip1': 'طوارئ IGD على مدار الساعة',
            'hero:chip2': 'تأمين BPJS والشركاء',
            'hero:chip3': '12 عيادة تخصصية',
            'hero:chip4': 'الفحص الشامل',
            'search:placeholder': 'مثال: IGD، قلب، أشعة، فحص شامل',
            'quick:igd': 'IGD',
            'quick:igd-sub': 'حالات الطوارئ',
            'quick:schedule': 'جداول الأطباء',
            'quick:schedule-sub': 'التأكد من الموعد',
            'quick:register': 'التسجيل',
            'quick:register-sub': 'مسار المريض',
            'quick:tariff': 'الرسوم',
            'quick:tariff-sub': 'بحث التكلفة',
            'quick:news': 'الأخبار',
            'quick:news-sub': 'أحدث المعلومات',
            'quick:feedback': 'الشكاوى',
            'quick:feedback-sub': 'إرسال ملاحظة'
        }
    };

    var curLang = function () {
        var v = localStorage.getItem(LANG_KEY);
        return (v === 'id' || v === 'en' || v === 'ms' || v === 'ja' || v === 'ar') ? v : DEFAULT_LANG;
    };
    var curTheme = function () {
        var v = localStorage.getItem(THEME_KEY);
        return (v === 'light') ? 'light' : 'dark';
    };
    var applyTheme = function (t) {
        if (t === 'light') { document.documentElement.setAttribute('data-theme', 'light'); }
        else { document.documentElement.removeAttribute('data-theme'); }
    };
    var applyLang = function (lang) {
        var dict = I18N[lang] || I18N[DEFAULT_LANG];
        var nodes = document.querySelectorAll('[data-i18n]');
        nodes.forEach(function (el) {
            var key = el.getAttribute('data-i18n');
            if (dict[key] !== undefined) {
                if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
                    el.placeholder = dict[key];
                } else if (el.hasAttribute('data-i18n-placeholder')) {
                    el.placeholder = dict[key];
                } else {
                    el.textContent = dict[key];
                }
            }
        });
        // update lang label
        var lbl = document.getElementById('langLabel');
        var lblM = document.getElementById('langLabelMobile');
        var code = { id: 'ID', en: 'EN', ms: 'MS', ja: 'JA', ar: 'AR' }[lang] || 'ID';
        if (lbl) lbl.textContent = code;
        if (lblM) lblM.textContent = code;
        document.documentElement.setAttribute('lang', lang);
        // theme-color transition
        var tc = document.querySelector('meta[name="theme-color"]');
        if (tc) {
            var lightTheme = document.documentElement.getAttribute('data-theme') === 'light';
            tc.setAttribute('content', lightTheme ? '#f4f6fb' : ((lang === 'ar') ? '#0d1b2a' : '#0b1a33'));
        }
    };

    // Lapisan React merender ulang <main> dari konten PHP sehingga hasil
    // terjemahan di DOM hilang; fungsi ini dipanggil lagi setelah render.
    window.rsauApplyLang = applyLang;
    var closeLangMenus = function () {
        var menus = document.querySelectorAll('.lang-menu');
        menus.forEach(function (m) { m.setAttribute('hidden', ''); });
        var btns = document.querySelectorAll('[id^="langToggle"]');
        btns.forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
    };
    // init
    applyTheme(curTheme());
    applyLang(curLang());
    // theme toggle
    function toggleTheme(btn) {
        var next = (curTheme() === 'light') ? 'dark' : 'light';
        localStorage.setItem(THEME_KEY, next);
        applyTheme(next);
    }
    function themeClick(btn) {
        toggleTheme(btn);
        // update visual icon? both icons always present; CSS swaps via [data-theme]
    }
    ['themeToggle', 'themeToggleMobile'].forEach(function (id) {
        var btn = document.getElementById(id);
        if (btn) btn.addEventListener('click', function () { themeClick(btn); });
    });

    /* ---------- Aksesibilitas: ukuran teks & kontras tinggi ---------- */
    var FONT_KEY = 'rsau_font';
    var CONTRAST_KEY = 'rsau_contrast';
    var FONT_LABEL = { sm: 'Kecil', md: 'Sedang', lg: 'Besar' };
    var curFont = function () {
        var v = localStorage.getItem(FONT_KEY);
        return (v === 'sm' || v === 'lg') ? v : 'md';
    };
    var curContrast = function () {
        return localStorage.getItem(CONTRAST_KEY) === 'high';
    };
    var applyFont = function (size) {
        var root = document.documentElement;
        root.classList.toggle('font-sm', size === 'sm');
        root.classList.toggle('font-lg', size === 'lg');
    };
    var applyContrast = function (on) {
        var root = document.documentElement;
        if (on) { root.setAttribute('data-contrast', 'high'); }
        else { root.removeAttribute('data-contrast'); }
    };
    var announce = function (msg) {
        var live = document.getElementById('a11yStatus');
        if (live) { live.textContent = msg; }
    };
    var syncFontButtons = function (size) {
        document.querySelectorAll('[data-font]').forEach(function (b) {
            b.setAttribute('aria-pressed', b.getAttribute('data-font') === size ? 'true' : 'false');
        });
    };
    var syncContrastButtons = function (on) {
        document.querySelectorAll('[data-contrast]').forEach(function (b) {
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
    };

    applyFont(curFont());
    applyContrast(curContrast());
    syncFontButtons(curFont());
    syncContrastButtons(curContrast());

    document.querySelectorAll('[data-font]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var size = btn.getAttribute('data-font');
            if (size !== 'sm' && size !== 'md' && size !== 'lg') return;
            localStorage.setItem(FONT_KEY, size);
            applyFont(size);
            syncFontButtons(size);
            announce('Ukuran teks: ' + FONT_LABEL[size]);
        });
    });
    document.querySelectorAll('[data-contrast]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var next = !curContrast();
            localStorage.setItem(CONTRAST_KEY, next ? 'high' : 'normal');
            applyContrast(next);
            syncContrastButtons(next);
            announce(next ? 'Mode kontras tinggi aktif.' : 'Mode kontras normal aktif.');
        });
    });

    // Popover pengaturan tampilan (desktop).
    var a11yToggle = document.getElementById('a11yToggle');
    var a11yMenu = document.getElementById('a11yMenu');
    var closeA11y = function (refocus) {
        if (!a11yMenu) return;
        a11yMenu.setAttribute('hidden', '');
        if (a11yToggle) {
            a11yToggle.setAttribute('aria-expanded', 'false');
            if (refocus) a11yToggle.focus();
        }
    };
    if (a11yToggle && a11yMenu) {
        a11yToggle.addEventListener('click', function (e) {
            e.stopPropagation();
            if (!a11yMenu.hasAttribute('hidden')) { closeA11y(false); return; }
            closeLangMenus();
            a11yMenu.removeAttribute('hidden');
            a11yToggle.setAttribute('aria-expanded', 'true');
            var first = a11yMenu.querySelector('button');
            if (first) first.focus();
        });
        document.addEventListener('click', function (e) {
            if (a11yMenu.hasAttribute('hidden')) return;
            if (e.target === a11yToggle || a11yMenu.contains(e.target)) return;
            closeA11y(false);
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && !a11yMenu.hasAttribute('hidden')) closeA11y(true);
        });
        // Panah kiri/kanan memilih ukuran teks; Tab berpindah antar kontrol.
        a11yMenu.addEventListener('keydown', function (e) {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            var sizes = [].slice.call(a11yMenu.querySelectorAll('[data-font]'));
            var idx = sizes.indexOf(document.activeElement);
            if (idx === -1) return;
            e.preventDefault();
            var next = (idx + (e.key === 'ArrowRight' ? 1 : -1) + sizes.length) % sizes.length;
            sizes[next].focus();
        });
    }

    // Esc menutup menu mobile dan mengembalikan fokus ke tombolnya.
    var mobileMenuBtn = document.getElementById('menuToggle');
    var mobileMenu = document.getElementById('mobileMenu');
    if (mobileMenuBtn && mobileMenu) {
        document.addEventListener('keydown', function (e) {
            if (e.key !== 'Escape' || mobileMenu.hasAttribute('hidden')) return;
            // Popover di dalam menu (mis. daftar bahasa) ditutup lebih dulu oleh
            // penangan masing-masing; Esc kedua baru menutup seluruh menu.
            if (document.querySelector('.lang-menu:not([hidden]), .a11y-menu:not([hidden])')) return;
            mobileMenu.setAttribute('hidden', '');
            mobileMenuBtn.setAttribute('aria-expanded', 'false');
            mobileMenuBtn.setAttribute('aria-label', 'Buka menu');
            mobileMenuBtn.focus();
        });
    }
    // lang toggle menus
    function langMenuToggle(toggleId, menuId) {
        var toggle = document.getElementById(toggleId);
        var menu = document.getElementById(menuId);
        if (!toggle || !menu) return;
        toggle.addEventListener('click', function (e) {
            e.stopPropagation();
            var open = !menu.hasAttribute('hidden');
            if (open) {
                menu.setAttribute('hidden', '');
                toggle.setAttribute('aria-expanded', 'false');
            } else {
                closeLangMenus();
                menu.removeAttribute('hidden');
                toggle.setAttribute('aria-expanded', 'true');
                var firstItem = menu.querySelector('button[data-lang]');
                if (firstItem) firstItem.focus();
            }
        });
    }
    langMenuToggle('langToggle', 'langMenu');
    langMenuToggle('langToggleMobile', 'langMenuMobile');
    // Navigasi panah di menu bahasa (role=menu).
    document.querySelectorAll('.lang-menu').forEach(function (menu) {
        menu.addEventListener('keydown', function (e) {
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
            var items = [].slice.call(menu.querySelectorAll('button[data-lang]'));
            if (!items.length) return;
            e.preventDefault();
            var idx = items.indexOf(document.activeElement);
            var step = e.key === 'ArrowDown' ? 1 : -1;
            var next = idx === -1 ? 0 : (idx + step + items.length) % items.length;
            items[next].focus();
        });
    });
    document.addEventListener('click', closeLangMenus);
    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        // Kembalikan fokus ke tombol pembuka agar pengguna keyboard tidak
        // kehilangan posisi saat popover yang sedang difokus disembunyikan.
        var openToggle = null;
        document.querySelectorAll('.lang-wrap').forEach(function (wrap) {
            var menu = wrap.querySelector('.lang-menu');
            if (menu && !menu.hasAttribute('hidden')) {
                openToggle = wrap.querySelector('[aria-haspopup="true"]');
            }
        });
        closeLangMenus();
        if (openToggle) openToggle.focus();
    });
    // lang menu items
    document.querySelectorAll('.lang-menu button[data-lang]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var lang = btn.getAttribute('data-lang');
            if (!lang) return;
            localStorage.setItem(LANG_KEY, lang);
            applyLang(lang);
            // mark active
            document.querySelectorAll('.lang-menu button[data-lang]').forEach(function (b) {
                b.classList.toggle('active', b.getAttribute('data-lang') === lang);
            });
            // keep open so user sees result
        });
    });
})();
/* =========================================================
   Pusat formulir praterisi (/unduhan)
   Isian hanya hidup di browser ini: pratinjau, cetak, dan draf
   localStorage. Tidak ada data yang dikirim ke server.
   ========================================================= */
(function initPraterisi() {
    var builder = document.getElementById('formBuilder');
    if (!builder) return;

    var forms = [].slice.call(builder.querySelectorAll('[data-praterisi]'));
    var rows = document.getElementById('sheetRows');
    var titleEl = document.getElementById('sheetTitle');
    var subEl = document.getElementById('sheetSub');
    var statementEl = document.getElementById('sheetStatement');
    var checksEl = document.getElementById('sheetChecks');
    var dateEl = document.getElementById('sheetDate');
    var statusEl = document.getElementById('praterisiStatus');
    var builderTitle = document.getElementById('formBuilderTitle');
    var closeBtn = builder.querySelector('[data-form-close]');
    var printBtn = builder.querySelector('[data-praterisi-print]');
    if (!forms.length || !rows || !titleEl) return;

    var DOTS = '………………………………………………';
    var MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli',
        'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    var LABELS = {
        sehat: 'Surat Keterangan Sehat',
        mcu: 'Pendaftaran MCU',
        persetujuan: 'Persetujuan Tindakan'
    };
    var STORE_PREFIX = 'rsau.praterisi.';
    var active = null;
    var saveTimer = null;
    var lastTrigger = null;

    function formType(form) {
        return form.getAttribute('data-praterisi') || '';
    }

    function formatDate(value) {
        var parts = String(value || '').split('-');
        if (parts.length !== 3) return String(value || '');
        var d = parseInt(parts[2], 10);
        var m = parseInt(parts[1], 10);
        var y = parseInt(parts[0], 10);
        if (!d || !m || !y || m < 1 || m > 12) return String(value || '');
        return d + ' ' + MONTHS[m - 1] + ' ' + y;
    }

    function todayLong() {
        var now = new Date();
        return now.getDate() + ' ' + MONTHS[now.getMonth()] + ' ' + now.getFullYear();
    }

    function valueOf(el) {
        if (el.tagName === 'SELECT') {
            var opt = el.options[el.selectedIndex];
            return opt && opt.value ? opt.textContent.trim() : '';
        }
        return String(el.value || '').trim();
    }

    function displayValue(el) {
        var value = valueOf(el);
        if (!value) return DOTS;
        return el.hasAttribute('data-date') ? formatDate(value) : value;
    }

    function syncPreview() {
        if (!active) return;
        var type = formType(active);

        titleEl.textContent = active.getAttribute('data-title') || 'Formulir';
        if (subEl) subEl.textContent = active.getAttribute('data-sub') || '';
        if (statementEl) statementEl.textContent = active.getAttribute('data-statement') || '';
        if (builderTitle) builderTitle.textContent = LABELS[type] || 'Formulir';
        if (dateEl) dateEl.textContent = todayLong();

        rows.textContent = '';
        [].slice.call(active.querySelectorAll('[data-print]')).forEach(function (el) {
            var tr = document.createElement('tr');
            var th = document.createElement('th');
            th.scope = 'row';
            th.textContent = el.getAttribute('data-print') || '';
            var td = document.createElement('td');
            td.textContent = displayValue(el);
            tr.appendChild(th);
            tr.appendChild(td);
            rows.appendChild(tr);
        });

        var checks = [].slice.call(active.querySelectorAll('[data-check-print]'));
        if (checksEl) {
            checksEl.textContent = '';
            checksEl.hidden = checks.length === 0;
            checks.forEach(function (box) {
                var li = document.createElement('li');
                li.textContent = (box.checked ? '☑ ' : '☐ ') + (box.getAttribute('data-check-print') || '');
                checksEl.appendChild(li);
            });
        }
    }

    function saveDraft(form) {
        try {
            var data = {};
            [].slice.call(form.elements).forEach(function (el) {
                if (!el.name) return;
                data[el.name] = el.type === 'checkbox' ? !!el.checked : el.value;
            });
            localStorage.setItem(STORE_PREFIX + formType(form), JSON.stringify(data));
        } catch (err) {
            // localStorage diblokir/penuh — pratinjau tetap jalan tanpa draf.
        }
    }

    function scheduleSave(form) {
        window.clearTimeout(saveTimer);
        saveTimer = window.setTimeout(function () {
            saveDraft(form);
        }, 400);
    }

    function restoreDraft(form) {
        try {
            var raw = localStorage.getItem(STORE_PREFIX + formType(form));
            if (!raw) return;
            var data = JSON.parse(raw);
            if (!data || typeof data !== 'object') return;
            [].slice.call(form.elements).forEach(function (el) {
                if (!el.name || !(el.name in data)) return;
                if (el.type === 'checkbox') {
                    el.checked = !!data[el.name];
                } else {
                    el.value = data[el.name] == null ? '' : String(data[el.name]);
                }
            });
        } catch (err) {
            // Draf rusak/tidak terbaca: biarkan formulir kosong.
        }
    }

    function openForm(type) {
        var match = null;
        forms.forEach(function (form) {
            var isMatch = formType(form) === type;
            form.hidden = !isMatch;
            if (isMatch) match = form;
        });
        if (!match) return;

        active = match;
        builder.hidden = false;
        syncPreview();

        if (statusEl) statusEl.textContent = '';
        if (builderTitle) builderTitle.textContent = LABELS[type] || 'Formulir';

        var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        builder.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
        var first = match.querySelector('input, select, textarea');
        if (first) {
            window.setTimeout(function () { first.focus({ preventScroll: true }); }, reduce ? 0 : 320);
        }
    }

    function closeForm() {
        if (active) saveDraft(active);
        builder.hidden = true;
        forms.forEach(function (form) { form.hidden = true; });
        active = null;
        if (statusEl) statusEl.textContent = '';
        if (lastTrigger) lastTrigger.focus();
    }

    document.querySelectorAll('[data-form-open]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            lastTrigger = btn;
            openForm(btn.getAttribute('data-form-open') || '');
        });
    });

    if (closeBtn) closeBtn.addEventListener('click', closeForm);

    forms.forEach(function (form) {
        restoreDraft(form);
        form.addEventListener('input', function () {
            if (form === active) syncPreview();
            scheduleSave(form);
        });
        form.addEventListener('change', function () {
            if (form === active) syncPreview();
            scheduleSave(form);
        });
        var reset = form.querySelector('[data-praterisi-reset]');
        if (reset) {
            reset.addEventListener('click', function () {
                if (!window.confirm('Kosongkan semua isian formulir ini? Draf tersimpan di perangkat juga dihapus.')) return;
                form.reset();
                try {
                    localStorage.removeItem(STORE_PREFIX + formType(form));
                } catch (err) {
                    // abaikan: localStorage tidak tersedia
                }
                syncPreview();
                if (statusEl) statusEl.textContent = 'Isian dikosongkan';
            });
        }
    });

    if (printBtn) {
        printBtn.addEventListener('click', function () {
            if (active) saveDraft(active);
            syncPreview();
            window.print();
        });
    }

    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape' || builder.hidden) return;
        closeForm();
    });

    window.addEventListener('pagehide', function () {
        if (active) saveDraft(active);
    });
})();
