(function () {
    'use strict';

    var search = document.querySelector('[data-glossary-search]');
    if (search) search.addEventListener('input', function () {
        var count = 0;
        document.querySelectorAll('[data-term]').forEach(function (row) {
            row.hidden = !row.textContent.toLocaleLowerCase('id').includes(search.value.toLocaleLowerCase('id'));
            if (!row.hidden) count++;
        });
        var empty = document.querySelector('[data-glossary-empty]');
        if (empty) empty.hidden = count > 0;
    });

    /* PWA: buku saku & checklist tetap terbuka saat sinyal lemah. */
    var banner = document.querySelector('[data-offline-banner]');

    function syncNetworkState() {
        if (!banner) return;
        banner.hidden = navigator.onLine;
    }

    syncNetworkState();
    window.addEventListener('online', syncNetworkState);
    window.addEventListener('offline', syncNetworkState);

    if ('serviceWorker' in navigator && window.isSecureContext) {
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {
                /* registrasi gagal (mis. mode privat): halaman tetap jalan online */
            });
        });
    }

    /* ------------------------------------------------------------------ */
    /* Progres checklist offline: simpan lokal, kirim otomatis saat online */
    /* ------------------------------------------------------------------ */
    var QUEUE_KEY = 'akreditasi_checklist_queue_v1';

    function readQueue() {
        try {
            var raw = localStorage.getItem(QUEUE_KEY);
            var parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            return [];
        }
    }

    function writeQueue(queue) {
        try {
            localStorage.setItem(QUEUE_KEY, JSON.stringify(queue || []));
        } catch (e) {
            /* penyimpanan penuh: abaikan, progres tetap terlihat di layar */
        }
    }

    function findChecklistForm() {
        var forms = document.querySelectorAll('form');
        for (var i = 0; i < forms.length; i++) {
            var form = forms[i];
            var action = form.getAttribute('action') || '';
            if (/\/akreditasirsas\/checklist/.test(action)) return form;
        }
        return null;
    }

    function collectForm(form) {
        var visible = [];
        var checked = [];
        form.querySelectorAll('input[name="visible[]"]').forEach(function (input) {
            if (input.value) visible.push(input.value);
        });
        form.querySelectorAll('input[name="checked[]"]:checked').forEach(function (input) {
            if (input.value) checked.push(input.value);
        });
        return { visible: visible, checked: checked, createdAt: Date.now() };
    }

    // Terapkan progres yang masih antre ke checkbox, agar centang offline
    // tetap terlihat setelah halaman dimuat ulang.
    function applyQueuedProgress() {
        var queue = readQueue();
        if (!queue.length) return;
        var desired = {};
        queue.forEach(function (item) {
            var checkedSet = {};
            (item.checked || []).forEach(function (key) { checkedSet[key] = true; });
            (item.visible || []).forEach(function (key) {
                desired[key] = !!checkedSet[key];
            });
        });
        Object.keys(desired).forEach(function (key) {
            var selector = 'input[name="checked[]"][value="' + key.replace(/"/g, '\\"') + '"]';
            var boxes = document.querySelectorAll(selector);
            boxes.forEach(function (box) { box.checked = desired[key]; });
        });
    }

    async function syncQueuedProgress() {
        if (!navigator.onLine) return;
        var queue = readQueue();
        if (!queue.length) return;

        var form = findChecklistForm();
        var csrfInput = form ? form.querySelector('input[name="_csrf"]') : null;
        var csrf = csrfInput ? csrfInput.value : '';

        var remaining = [];
        var synced = 0;
        for (var i = 0; i < queue.length; i++) {
            var item = queue[i];
            try {
                var formData = new FormData();
                if (csrf) formData.append('_csrf', csrf);
                (item.visible || []).forEach(function (value) { formData.append('visible[]', value); });
                (item.checked || []).forEach(function (value) { formData.append('checked[]', value); });

                var response = await fetch('/akreditasirsas/checklist', {
                    method: 'POST',
                    body: formData,
                    credentials: 'same-origin',
                    redirect: 'follow'
                });

                if (response && response.ok) {
                    synced++;
                } else {
                    remaining.push(item);
                }
            } catch (e) {
                remaining.push(item);
                // hentikan antrean berikutnya sampai sinyal stabil
                for (var j = i + 1; j < queue.length; j++) remaining.push(queue[j]);
                break;
            }
        }

        writeQueue(remaining);

        if (synced > 0 && remaining.length === 0) {
            // Muat ulang agar status server (sesi) menjadi sumber kebenaran.
            window.location.reload();
        }
    }

    document.addEventListener('submit', function (event) {
        var form = event.target;
        if (!form || form.tagName !== 'FORM') return;
        var action = form.getAttribute('action') || '';
        if (!/\/akreditasirsas\/checklist/.test(action)) return;
        var method = (form.getAttribute('method') || 'get').toLowerCase();
        if (method !== 'post' || navigator.onLine) return;

        event.preventDefault();
        var item = collectForm(form);
        var queue = readQueue();
        queue.push(item);
        writeQueue(queue);

        var notice = form.querySelector('[data-offline-submit]');
        if (!notice) {
            notice = document.createElement('p');
            notice.className = 'notice';
            notice.setAttribute('data-offline-submit', '');
            notice.setAttribute('role', 'alert');
            form.appendChild(notice);
        }
        notice.textContent = 'Anda sedang offline. Progres checklist disimpan lokal dan akan dikirim otomatis saat sinyal kembali.';
    });

    applyQueuedProgress();

    window.addEventListener('online', function () {
        syncNetworkState();
        syncQueuedProgress();
    });

    if (navigator.onLine) {
        window.setTimeout(syncQueuedProgress, 300);
    }
}());
