(function () {
    'use strict';
    var form = document.querySelector('[data-ikp-form]');
    if (!form) return;
    var conditionals = form.querySelectorAll('[data-show-field]');
    function updateFields() {
        // Dua lintasan juga menangani field yang bergantung pada pilihan kondisional lain.
        for (var pass = 0; pass < 2; pass++) {
            conditionals.forEach(function (wrapper) {
                var source = form.elements.namedItem(wrapper.dataset.showField);
                var active = source && !source.disabled
                    && wrapper.dataset.showValues.split(',').indexOf(source.value) !== -1;
                wrapper.hidden = !active;
                wrapper.querySelectorAll('input, select, textarea').forEach(function (input) {
                    input.disabled = !active;
                });
            });
        }
    }
    form.addEventListener('change', updateFields);
    updateFields();
    var errors = document.getElementById('ikp-errors');
    if (errors) errors.focus();
    form.addEventListener('submit', function () {
        var button = form.querySelector('button[type="submit"]');
        if (button) {
            button.disabled = true;
            button.textContent = 'Menyimpan…';
        }
    });
    window.addEventListener('pageshow', function () {
        var button = form.querySelector('button[type="submit"]');
        if (button && button.disabled) window.location.reload();
    });
}());
