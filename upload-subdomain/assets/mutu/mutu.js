(function () {
    'use strict';
    var navigation = document.querySelector('details.navigation');
    if (navigation && window.matchMedia('(max-width: 800px)').matches) navigation.open = false;
    function conditions(form) {
        form.querySelectorAll('[data-condition-name]').forEach(function (wrapper) {
            var source = form.elements.namedItem(wrapper.dataset.conditionName);
            var enabled = source && !source.disabled && source.value === wrapper.dataset.conditionValue;
            wrapper.hidden = !enabled;
            wrapper.querySelectorAll('input, select, textarea').forEach(function (field) { field.disabled = !enabled; });
        });
    }
    document.querySelectorAll('[data-observation-form]').forEach(function (form) {
        form.addEventListener('change', function () { conditions(form); });
        form.querySelectorAll('[data-repeat]').forEach(function (repeater) {
            var add = repeater.querySelector('[data-add-row]');
            add.addEventListener('click', function () {
                var next = Number(repeater.dataset.nextIndex || 0);
                if (repeater.querySelectorAll('[data-repeat-row]').length >= 1000) return;
                var fragment = repeater.querySelector('template').content.cloneNode(true);
                fragment.querySelectorAll('*').forEach(function (element) {
                    ['name', 'id', 'for', 'data-condition-name'].forEach(function (attribute) {
                        var value = element.getAttribute(attribute);
                        if (value) element.setAttribute(attribute, value.replace(/__INDEX__/g, String(next)));
                    });
                });
                repeater.querySelector('[data-repeat-rows]').appendChild(fragment);
                repeater.dataset.nextIndex = String(next + 1);
                conditions(form);
            });
            repeater.addEventListener('click', function (event) {
                if (event.target.matches('[data-remove-row]')) event.target.closest('[data-repeat-row]').remove();
            });
        });
        conditions(form);
    });
    document.querySelectorAll('[data-print]').forEach(function (button) {
        button.addEventListener('click', function () {
            var closed = Array.from(document.querySelectorAll('details:not([open])'));
            closed.forEach(function (detail) { detail.open = true; });
            window.addEventListener('afterprint', function restore() {
                closed.forEach(function (detail) { detail.open = false; });
                window.removeEventListener('afterprint', restore);
            });
            window.print();
        });
    });
    var error = document.querySelector('[data-errors]');
    if (error) error.focus();
    var month = document.getElementById('filter_month');
    var quarter = document.getElementById('filter_quarter');
    if (month && quarter) {
        month.addEventListener('change', function () { if (month.value !== '0') quarter.value = '0'; });
        quarter.addEventListener('change', function () { if (quarter.value !== '0') month.value = '0'; });
    }
}());
