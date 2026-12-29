/**
 * Halaman absensi pegawai: pengambilan lokasi GPS, kompresi foto di ponsel,
 * dan antrean offline untuk area dengan sinyal buruk.
 *
 * Skrip eksternal (bukan inline) karena CSP proyek adalah `script-src 'self'`.
 * Lokasi yang dikirim hanya usulan; server menghitung ulang jaraknya.
 */
(function () {
    'use strict';

    var QUEUE_KEY = 'absensi-queue';
    var MAX_QUEUE = 5;

    // ---------------- Utilitas ----------------

    function pad(n) {
        return String(n).padStart(2, '0');
    }

    /** Jam perangkat dalam bentuk 'Y-m-d H:i:s' (untuk deteksi jam menyimpang). */
    function deviceTime() {
        var d = new Date();
        return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
            + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    }

    function setStatus(el, message, kind) {
        if (!el) {
            return;
        }
        el.textContent = message;
        el.classList.remove('is-ok');
        el.classList.remove('is-error');
        if (kind === 'ok') {
            el.classList.add('is-ok');
        } else if (kind === 'error') {
            el.classList.add('is-error');
        }
    }

    function queue() {
        try {
            return JSON.parse(window.localStorage.getItem(QUEUE_KEY) || '[]');
        } catch (e) {
            return [];
        }
    }

    function saveQueue(items) {
        try {
            window.localStorage.setItem(QUEUE_KEY, JSON.stringify(items.slice(-MAX_QUEUE)));
        } catch (e) {
            // Penyimpanan penuh/tidak tersedia: absen daring tetap dapat dikirim.
        }
    }

    function dataUrlToBlob(dataUrl) {
        var parts = String(dataUrl || '').split(',');
        var mime = (parts[0] || '').match(/:(.*?);/);
        var binary = window.atob(parts[1] || '');
        var bytes = new Uint8Array(binary.length);
        for (var i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return new Blob([bytes], { type: mime ? mime[1] : 'image/jpeg' });
    }

    // ---------------- Antrean offline ----------------

    function flushQueue() {
        var items = queue();
        if (items.length === 0 || !navigator.onLine) {
            return;
        }
        var pending = [];
        var chain = Promise.resolve();

        // Token CSRF bisa saja sudah diperbarui sejak item diantrekan; pakai token
        // halaman yang sedang terbuka agar kiriman ulang tidak ditolak 419.
        // Tanpa token (mis. sesi sudah berakhir) jangan mencoba: kiriman hanya akan
        // ditolak dan antrean berputar tanpa hasil.
        var freshToken = document.querySelector('input[name="_csrf"]');
        if (!freshToken || !freshToken.value) {
            return;
        }

        items.forEach(function (item) {
            chain = chain.then(function () {
                var body = new FormData();
                Object.keys(item.fields || {}).forEach(function (key) {
                    body.append(key, item.fields[key]);
                });
                if (freshToken && freshToken.value) {
                    body.set('_csrf', freshToken.value);
                }
                // Jam saat tombol absen ditekan (server memakainya bila wajar lalu
                // menandai baris perlu verifikasi), bukan jam pengiriman ulang.
                if (item.at) {
                    body.append('offline_at', item.at);
                }
                if (item.photo && item.photo.data) {
                    body.append('photo', dataUrlToBlob(item.photo.data), 'absen.jpg');
                }
                return window.fetch(item.action, {
                    method: 'POST',
                    body: body,
                    credentials: 'same-origin'
                }).then(function (response) {
                    // fetch mengikuti redirect. Sesi yang sudah berakhir diarahkan ke
                    // /absensi/masuk dengan status 200 — tanpa pemeriksaan URL ini,
                    // absen akan dianggap terkirim lalu hilang dari antrean.
                    var finalUrl = null;
                    try {
                        finalUrl = new URL(response.url, window.location.origin);
                    } catch (e) {
                        finalUrl = null;
                    }
                    var needsLogin = finalUrl !== null && finalUrl.pathname === '/absensi/masuk';
                    if (!response.ok || needsLogin) {
                        pending.push(item);
                    }
                }).catch(function () {
                    pending.push(item);
                });
            });
        });

        chain.then(function () {
            saveQueue(pending);
            if (pending.length === 0 && items.length > 0) {
                window.location.reload();
            }
        });
    }

    // ---------------- Foto ----------------

    function compress(file, maxSide, quality) {
        return new Promise(function (resolve) {
            if (!file || !/^image\//.test(file.type)) {
                resolve(null);
                return;
            }
            var reader = new FileReader();
            reader.onload = function () {
                var img = new Image();
                img.onload = function () {
                    var scale = Math.min(1, maxSide / Math.max(img.width, img.height));
                    var width = Math.max(1, Math.round(img.width * scale));
                    var height = Math.max(1, Math.round(img.height * scale));
                    var canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;
                    var ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, width, height);
                    resolve(canvas.toDataURL('image/jpeg', quality));
                };
                img.onerror = function () {
                    resolve(null);
                };
                img.src = reader.result;
            };
            reader.onerror = function () {
                resolve(null);
            };
            reader.readAsDataURL(file);
        });
    }

    // ---------------- Lokasi ----------------

    function locate(form, state) {
        var status = form.querySelector('[data-geo-status]');
        var submit = form.querySelector('[data-geo-submit]');
        var maxAccuracy = parseInt(form.dataset.akurasiMaks || '150', 10);

        if (!('geolocation' in navigator)) {
            setStatus(status, 'Peramban ini tidak mendukung lokasi GPS. Pakai peramban lain atau hubungi admin.', 'error');
            return;
        }

        setStatus(status, 'Mengambil lokasi GPS…');
        if (submit) {
            submit.disabled = true;
        }

        var done = false;
        var timer = window.setTimeout(function () {
            if (done) {
                return;
            }
            done = true;
            if (submit) {
                submit.disabled = false;
            }
            setStatus(status, 'Lokasi belum terbaca (melebihi 20 detik). Coba di area terbuka lalu tekan "Ambil ulang lokasi".', 'error');
        }, 20000);

        function finish() {
            if (done) {
                return false;
            }
            done = true;
            window.clearTimeout(timer);
            return true;
        }

        navigator.geolocation.getCurrentPosition(function (position) {
            if (!finish()) {
                return;
            }
            var accuracy = Math.round(position.coords.accuracy || 0);
            var lat = form.querySelector('[data-geo="lat"]');
            var lng = form.querySelector('[data-geo="lng"]');
            var acc = form.querySelector('[data-geo="accuracy"]');
            var time = form.querySelector('[data-geo="device_time"]');
            if (lat) { lat.value = position.coords.latitude; }
            if (lng) { lng.value = position.coords.longitude; }
            if (acc) { acc.value = accuracy; }
            if (time) { time.value = deviceTime(); }
            state.located = true;

            if (accuracy > maxAccuracy) {
                setStatus(status, 'Lokasi terbaca tetapi masih kasar (±' + accuracy + ' m). Keluar ke area terbuka lalu tekan "Ambil ulang lokasi".', 'error');
            } else {
                setStatus(status, 'Lokasi terbaca: akurasi ±' + accuracy + ' m. Absen siap dikirim.', 'ok');
            }
            if (submit) {
                submit.disabled = false;
            }
        }, function (error) {
            if (!finish()) {
                return;
            }
            var message = 'Lokasi tidak dapat diambil. Coba lagi.';
            if (error.code === 1) {
                message = 'Izin lokasi ditolak. Buka pengaturan situs di peramban (ikon kunci) lalu izinkan lokasi, kemudian muat ulang halaman.';
            } else if (error.code === 2) {
                message = 'Lokasi tidak tersedia. Aktifkan GPS/Location di ponsel dan coba lagi di tempat terbuka.';
            } else if (error.code === 3) {
                message = 'Pengambilan lokasi kehabisan waktu. Coba lagi di tempat terbuka.';
            }
            if (submit) {
                submit.disabled = false;
            }
            setStatus(status, message, 'error');
        }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    }

    // ---------------- Inisialisasi form ----------------

    document.querySelectorAll('[data-geo-form]').forEach(function (form) {
        var state = { located: false, photo: null, queued: false };
        var status = form.querySelector('[data-geo-status]');
        var retry = form.querySelector('[data-geo-retry]');

        locate(form, state);

        if (retry) {
            retry.addEventListener('click', function () {
                locate(form, state);
            });
        }

        var photoInput = form.querySelector('[data-photo]');
        var preview = form.querySelector('[data-photo-preview]');
        if (photoInput) {
            photoInput.addEventListener('change', function () {
                var file = photoInput.files && photoInput.files[0];
                state.photo = null;
                if (!file) {
                    if (preview) {
                        preview.hidden = true;
                        preview.innerHTML = '';
                    }
                    return;
                }
                compress(file, 720, 0.7).then(function (dataUrl) {
                    if (!dataUrl) {
                        return;
                    }
                    state.photo = { name: 'absen.jpg', data: dataUrl };
                    if (preview) {
                        preview.hidden = false;
                        preview.innerHTML = '';
                        var img = document.createElement('img');
                        img.src = dataUrl;
                        img.alt = 'Pratinjau foto absen';
                        img.width = 160;
                        preview.appendChild(img);
                    }
                    // Kirim versi kecil, bukan berkas asli dari kamera.
                    try {
                        var blob = dataUrlToBlob(dataUrl);
                        var dt = new DataTransfer();
                        dt.items.add(new File([blob], 'absen.jpg', { type: 'image/jpeg' }));
                        photoInput.files = dt.files;
                    } catch (e) {
                        // DataTransfer tidak tersedia: server tetap membatasi ukuran berkas.
                    }
                });
            });
        }

        form.addEventListener('submit', function (event) {
            var lat = form.querySelector('[data-geo="lat"]');
            if (!lat || lat.value === '') {
                event.preventDefault();
                setStatus(status, 'Lokasi belum terbaca, absen belum dikirim. Tunggu beberapa detik atau tekan "Ambil ulang lokasi".', 'error');
                locate(form, state);
                return;
            }

            var time = form.querySelector('[data-geo="device_time"]');
            if (time) {
                time.value = deviceTime();
            }

            if (!navigator.onLine) {
                event.preventDefault();
                // Tekan dua kali saat offline tidak boleh membuat dua antrean.
                if (state.queued) {
                    setStatus(status, 'Absen sudah tersimpan di antrean perangkat ini. Tutup halaman bila selesai — absen terkirim otomatis saat sinyal kembali.', 'ok');
                    return;
                }
                var fields = {};
                new FormData(form).forEach(function (value, key) {
                    if (typeof value === 'string') {
                        fields[key] = value;
                    }
                });
                var items = queue();
                items.push({ action: form.action, fields: fields, photo: state.photo, at: deviceTime() });
                saveQueue(items);
                state.queued = true;
                setStatus(status, 'Tidak ada sinyal. Absen disimpan di perangkat ini dan akan dikirim otomatis begitu jaringan kembali.', 'ok');
            }
        });
    });

    window.addEventListener('online', flushQueue);
    flushQueue();

    // ---------------- PWA: service worker & pemasangan ke layar utama ----------------

    /**
     * Daftarkan service worker (cache aset + halaman offline).
     * Hanya tersedia pada konteks aman (HTTPS atau localhost); kegagalan
     * pendaftaran tidak boleh mengganggu absen. Ditambahkan ke event 'load'
     * agar tidak berebut bandwidth dengan muat pertama halaman.
     */
    function registerServiceWorker() {
        if (!('serviceWorker' in navigator) || !window.isSecureContext) {
            return;
        }
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {
                // Pendaftaran gagal: halaman absensi tetap berfungsi normal.
            });
        });
    }

    var installPrompt = null;
    var installButton = document.querySelector('[data-install-button]');
    var installHint = document.querySelector('[data-install-hint]');
    var installStatus = document.querySelector('[data-install-status]');
    var isStandalone = window.matchMedia('(display-mode: standalone)').matches
        || window.navigator.standalone === true;

    function markInstalled() {
        if (installButton) {
            installButton.hidden = true;
        }
        if (installStatus) {
            installStatus.hidden = false;
        }
        if (installHint) {
            installHint.hidden = true;
        }
    }

    if (isStandalone) {
        markInstalled();
    }

    // Chrome/Edge Android: tawaran pemasangan resmi.
    window.addEventListener('beforeinstallprompt', function (event) {
        event.preventDefault();
        installPrompt = event;
        if (installButton) {
            installButton.hidden = false;
        }
        if (installHint) {
            installHint.hidden = true;
        }
    });

    if (installButton) {
        installButton.addEventListener('click', function () {
            if (!installPrompt) {
                // Peramban belum menawarkan (mis. iOS/Safari, atau syarat belum lengkap).
                if (installHint) {
                    installHint.hidden = false;
                }
                installButton.hidden = true;
                return;
            }
            installPrompt.prompt();
            installPrompt.userChoice.then(function () {
                installPrompt = null;
                installButton.hidden = true;
            });
        });
    }

    window.addEventListener('appinstalled', markInstalled);

    registerServiceWorker();
}());
