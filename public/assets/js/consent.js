/**
 * Consent banner + Google Analytics 4.
 *
 * Skrip ini TIDAK memuat GA sebelum pengunjung menekan "Terima analitik".
 * Pilihan disimpan di cookie first-party `rsau_consent` (180 hari) yang juga
 * dibaca server untuk menyembunyikan banner pada kunjungan berikutnya.
 *
 * Query string sengaja dibuang dari page_location: /tiket?code=… dan
 * /riwayat?phone=… memuat identitas pasien dan tidak boleh dikirim ke Google.
 */
(function () {
    'use strict';

    var banner = document.getElementById('consentBanner');
    if (!banner) {
        return;
    }

    var COOKIE = 'rsau_consent';
    var MAX_AGE = 15552000; // 180 hari
    var gaId = (banner.getAttribute('data-ga-id') || '').trim();
    var initialChoice = (banner.getAttribute('data-choice') || '').trim();

    function saveChoice(value) {
        var secure = window.location.protocol === 'https:' ? '; Secure' : '';
        document.cookie = COOKIE + '=' + value + '; Max-Age=' + MAX_AGE + '; Path=/; SameSite=Lax' + secure;
    }

    function loadAnalytics() {
        if (!gaId || window.__rsauGaLoaded) {
            return;
        }
        window.__rsauGaLoaded = true;

        window.dataLayer = window.dataLayer || [];
        function gtag() {
            window.dataLayer.push(arguments);
        }
        window.gtag = gtag;
        gtag('js', new Date());
        gtag('config', gaId, {
            anonymize_ip: true,
            // Tanpa query & hash: kode tiket / nomor telepon tidak terkirim.
            page_location: window.location.origin + window.location.pathname
        });

        var script = document.createElement('script');
        script.async = true;
        script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(gaId);
        document.head.appendChild(script);
    }

    function forgetAnalyticsCookies() {
        document.cookie.split(';').forEach(function (part) {
            var name = part.split('=')[0].trim();
            if (name.indexOf('_ga') === 0) {
                document.cookie = name + '=; Max-Age=0; Path=/';
            }
        });
    }

    function applyChoice(value) {
        saveChoice(value);
        banner.hidden = true;

        if (value === 'granted') {
            loadAnalytics();
            return;
        }

        // Menolak setelah pernah menerima: hentikan pengukuran berikutnya dan
        // bersihkan cookie GA. Hit yang sudah terkirim tidak bisa ditarik ulang.
        if (window.gtag) {
            window.gtag('consent', 'update', { analytics_storage: 'denied' });
        }
        forgetAnalyticsCookies();
    }

    if (initialChoice === 'granted') {
        loadAnalytics();
    }

    banner.addEventListener('click', function (event) {
        var button = event.target.closest('[data-consent-choice]');
        if (!button) {
            return;
        }
        applyChoice(button.getAttribute('data-consent-choice'));
    });

    document.querySelectorAll('[data-consent-open]').forEach(function (trigger) {
        trigger.addEventListener('click', function () {
            banner.hidden = false;
            var first = banner.querySelector('[data-consent-choice]');
            if (first) {
                first.focus();
            }
        });
    });
})();
