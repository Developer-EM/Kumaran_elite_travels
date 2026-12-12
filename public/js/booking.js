/**
 * Booking page form (markup: src/views/pages/booking.ts, rules: BOOKING_FIELDS in src/lib/enquiry.ts).
 *   - ?service=<key> pre-selects a service (data-keys / names / older names); unknown: none.
 *   - Only the fields the chosen service asks for are shown (data-show / data-required-for).
 *   - Submit: validate (the server's rules), open WhatsApp with the details (number from Contact
 *     settings, body[data-whatsapp]) while the click still counts as the visitor's action, and save
 *     the booking through POST /api/enquiry (form: "booking"). If saving fails, WhatsApp still has
 *     every detail and a short note says so. "Open WhatsApp again" covers a blocked pop-up.
 */
(function () {
  'use strict';

  var form = document.getElementById('bookingForm');
  if (!form) return;

  var wrap = document.getElementById('bookingFormWrap');
  var done = document.getElementById('bookingDone');
  var doneNote = document.getElementById('bookingDoneNote');
  var again = document.getElementById('bookingWhatsAppAgain');
  var another = document.getElementById('bookingAnother');
  var statusEl = document.getElementById('bookingStatus');
  var submitBtn = document.getElementById('bookingSubmit');
  var submitLabel = submitBtn ? submitBtn.querySelector('span') : null;
  var WA_NUMBER = (document.body.dataset.whatsapp || '').replace(/\D/g, '');
  var service = form.elements.namedItem('service');
  var busy = false;

  function field(name) {
    return form.elements.namedItem(name);
  }

  // --- Dates: "today" is India's date, as on the server ---
  function todayIndia() {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    } catch (e) {
      return form.dataset.today || '';
    }
  }

  // --- Fields for the chosen service ---
  function kindOf() {
    var o = service.selectedOptions[0];
    return o && o.value ? o.dataset.kind || '' : '';
  }

  /** No service chosen: every field is shown. Otherwise only the service's fields. */
  function applyKind() {
    var kind = kindOf();
    form.querySelectorAll('[data-show]').forEach(function (box) {
      var on = !kind || box.dataset.show.split(' ').indexOf(kind) !== -1;
      var required = !kind ? box.dataset.requiredFor !== undefined : (box.dataset.requiredFor || '').split(' ').indexOf(kind) !== -1;
      box.hidden = !on;
      box.querySelectorAll('input, select, textarea').forEach(function (c) {
        c.disabled = !on; // disabled controls are neither validated nor sent
        c.required = on && required;
        if (!on) setError(c, '');
      });
      var mark = box.querySelector('.bk-req');
      if (mark) mark.hidden = !required;
    });
  }

  /** ?service=airport (or a service name). Unknown or missing: no service selected. */
  function preselect() {
    var value = '';
    try {
      value = (new URLSearchParams(window.location.search).get('service') || '').trim().toLowerCase();
    } catch (e) {
      value = '';
    }
    if (!value) return;
    var match = Array.prototype.find.call(service.options, function (o) {
      if (!o.value) return false;
      var keys = (o.dataset.keys || '').split(' ');
      var aliases = (o.dataset.aliases || '').toLowerCase().split('|');
      return keys.indexOf(value) !== -1 || o.value.toLowerCase() === value || aliases.indexOf(value) !== -1;
    });
    if (match) service.value = match.value;
  }

  // --- Errors and status ---
  function setError(control, message) {
    var box = document.getElementById(control.id + '-error');
    if (box) box.textContent = message;
    control.classList.toggle('is-invalid', Boolean(message));
    if (message) control.setAttribute('aria-invalid', 'true');
    else control.removeAttribute('aria-invalid');
  }

  function setStatus(message, type) {
    statusEl.textContent = message || '';
    statusEl.className = 'cf-status' + (message ? ' is-visible cf-status--' + (type || 'info') : '');
  }

  function labelText(c) {
    var label = form.querySelector('label[for="' + c.id + '"]');
    return label ? label.textContent.replace(/\(optional\)|\*/g, '').trim().toLowerCase() : 'this field';
  }

  /** The server's rules (src/lib/enquiry.ts). Returns the controls with an error. */
  function validate() {
    var bad = [];
    var today = todayIndia();
    function check(c, message) {
      setError(c, message);
      if (message) bad.push(c);
    }
    check(service, service.value ? '' : 'Please choose a service.');
    var name = field('name');
    check(name, name.value.trim().length < 2 ? 'Please enter your full name.' : '');
    var phone = field('phone');
    var digits = phone.value.replace(/[\s\-().]/g, '');
    check(phone, !digits ? 'Please enter your phone number.' : /^(?:\+?91|0)?\d{10}$/.test(digits) ? '' : 'Enter a 10-digit Indian mobile number (optionally with +91).');

    form.querySelectorAll('[data-show]:not([hidden]) input, [data-show]:not([hidden]) select').forEach(function (c) {
      if (c.disabled) return;
      var v = c.value.trim();
      var message = '';
      if (!v) {
        if (c.required) message = (c.type === 'date' ? 'Please choose the ' : 'Please enter the ') + labelText(c) + '.';
      } else if (c.type === 'date') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) message = 'Please choose a valid travel date.';
        else if (v < today) message = 'The travel date cannot be in the past.';
      } else if (c.type === 'time') {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) message = 'Please choose a valid time.';
      } else if (c.type === 'number') {
        var n = Number(v);
        if (!Number.isInteger(n) || n < Number(c.min) || n > Number(c.max)) message = 'Enter a number from ' + c.min + ' to ' + c.max + '.';
      } else if (c.type === 'text' && v.length < 2) {
        message = 'Please enter a valid ' + labelText(c) + '.';
      }
      check(c, message);
    });
    return bad;
  }

  // --- WhatsApp message: plain text, empty details left out ---
  function value(name) {
    var c = field(name);
    return c && !c.disabled ? (c.value || '').trim() : '';
  }

  function prettyPhone(v) {
    var m = /^(?:\+?91|0)?(\d{10})$/.exec(v.replace(/[\s\-().]/g, ''));
    return m ? '+91 ' + m[1].slice(0, 5) + ' ' + m[1].slice(5) : v;
  }

  function prettyDate(v) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
    var d = new Date(v + 'T00:00:00Z');
    try {
      return new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
    } catch (e) {
      return v;
    }
  }

  function prettyTime(v) {
    var m = /^(\d{2}):(\d{2})$/.exec(v);
    if (!m) return v;
    var h = Number(m[1]);
    return ((h % 12) || 12) + ':' + m[2] + ' ' + (h < 12 ? 'AM' : 'PM');
  }

  function whatsappUrl() {
    var lines = [];
    function add(label, v) {
      if (v) lines.push(label + ': ' + v);
    }
    add('Service', value('service'));
    add('Name', value('name'));
    add('Phone', prettyPhone(value('phone')));
    add('Pickup', value('pickup'));
    add('Drop', value('drop'));
    add('Date', prettyDate(value('travel_date')));
    add('Time', prettyTime(value('travel_time')));
    add('Passengers', value('passengers'));
    add('Vehicle', value('vehicle') || (field('vehicle') && !field('vehicle').disabled ? 'No preference' : ''));
    add('Message', value('message'));
    var text = 'Hi Kumaran Elite Travels,\n\nI would like to book a ride.\n\n' + lines.join('\n');
    return 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(text);
  }

  function payload() {
    var data = { form: 'booking', page: window.location.pathname };
    new FormData(form).forEach(function (v, k) {
      data[k] = typeof v === 'string' ? v.trim() : '';
    });
    return data;
  }

  // --- Sending ---
  function showDone(url, note) {
    again.setAttribute('href', url);
    doneNote.textContent = note || '';
    doneNote.hidden = !note;
    wrap.hidden = true;
    done.hidden = false;
    done.focus();
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    setStatus('');
    var bad = validate();
    if (bad.length) {
      setStatus('Please check the highlighted fields.', 'error');
      bad[0].focus();
      return;
    }
    if (!WA_NUMBER) {
      setStatus('WhatsApp is not available right now. Please call us to book.', 'error');
      return;
    }
    busy = true;
    if (submitBtn) submitBtn.disabled = true;
    if (submitLabel) submitLabel.textContent = 'Sending…';

    var url = whatsappUrl();
    // Opened now, inside the click, so browsers do not block it.
    window.open(url, '_blank', 'noopener');

    fetch('/api/enquiry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      keepalive: true, // finishes even if the phone switches to the WhatsApp app
      body: JSON.stringify(payload()),
    })
      .then(function (res) {
        return res
          .json()
          .catch(function () {
            return {};
          })
          .then(function (data) {
            return { ok: res.ok && data.ok === true, status: res.status, data: data };
          });
      })
      .catch(function () {
        return { ok: false, status: 0, data: {} };
      })
      .then(function (r) {
        busy = false;
        if (submitBtn) submitBtn.disabled = false;
        if (submitLabel) submitLabel.textContent = 'Book via WhatsApp';
        if (r.ok) return showDone(url, '');
        if (r.status === 400 && r.data && r.data.errors) {
          var first = null;
          Object.keys(r.data.errors).forEach(function (k) {
            var c = field(k);
            if (c && c.id) {
              setError(c, r.data.errors[k]);
              if (!first) first = c;
            }
          });
          if (first) {
            setStatus('Please check the highlighted fields. Your WhatsApp message was still prepared.', 'error');
            first.focus();
            return;
          }
        }
        showDone(url, 'We could not save your booking on our website just now, but WhatsApp has all your details. Just press Send in WhatsApp and we will confirm your ride.');
      });
  });

  another.addEventListener('click', function () {
    form.reset();
    form.querySelectorAll('[aria-invalid]').forEach(function (c) {
      setError(c, '');
    });
    setStatus('');
    applyKind();
    done.hidden = true;
    wrap.hidden = false;
    service.focus();
  });

  // --- Live updates ---
  service.addEventListener('change', function () {
    applyKind();
    setError(service, '');
  });
  form.addEventListener('input', function (e) {
    var c = e.target;
    if (c && c.id && c.hasAttribute('aria-invalid')) setError(c, '');
  });
  var date = field('travel_date');
  if (date) date.min = todayIndia();

  preselect();
  applyKind();
})();
