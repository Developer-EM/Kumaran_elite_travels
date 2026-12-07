/**
 * "Plan Your Journey" enquiry popup (markup: src/views/enquiry.ts, rules: src/lib/enquiry.ts).
 * Loaded on every public page. Opens from the Enquiry Now tab and from any button with
 * data-enquire-service (optional data-enquire-msg, data-enquire-item to preselect a package,
 * vehicle or place). Sends to POST /api/enquiry; "WhatsApp Us" opens WhatsApp with the details.
 */
(function () {
  'use strict';

  const backdrop = document.getElementById('enquiryModalBackdrop');
  const form = document.getElementById('enquiryForm');
  if (!backdrop || !form) return;

  const modal = backdrop.querySelector('.enquiry-modal');
  const closeBtn = document.getElementById('enquiryModalClose');
  const sideTab = document.getElementById('enquirySideTab');
  const statusEl = document.getElementById('eqStatus');
  const submitBtn = document.getElementById('eqSubmitBtn');
  const submitLabel = submitBtn ? submitBtn.querySelector('span') : null;
  const submitIcon = submitBtn ? submitBtn.querySelector('i') : null;
  const waBtn = document.getElementById('eqWhatsApp');
  const waDefaultHref = waBtn ? waBtn.getAttribute('href') : '';
  const WA_NUMBER = (document.body.dataset.whatsapp || '').replace(/\D/g, '');
  const field = function (name) {
    return form.elements.namedItem(name);
  };
  const service = field('service');

  let lastTrigger = null;
  let busy = false;
  let sent = false;
  let closeTimer = 0;

  // --- Dates: "today" is India's date, as on the server ---
  function todayIndia() {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    } catch (e) {
      return form.dataset.today || '';
    }
  }

  function updateDateLimits() {
    const today = todayIndia();
    const d = field('travel_date');
    const r = field('return_date');
    if (d) d.min = today;
    if (r) r.min = (d && d.value) || today;
  }

  // --- Which fields the chosen service asks for ---
  function kindOf() {
    const o = service && service.selectedOptions[0];
    return o && o.value ? o.dataset.kind || '' : '';
  }

  function applyKind() {
    const kind = kindOf();
    form.dataset.kind = kind;
    form.querySelectorAll('[data-show]').forEach(function (wrap) {
      const on = Boolean(kind) && wrap.dataset.show.split(' ').indexOf(kind) !== -1;
      const required = on && (wrap.dataset.requiredFor || '').split(' ').indexOf(kind) !== -1;
      wrap.hidden = !on;
      wrap.querySelectorAll('input, select, textarea').forEach(function (c) {
        // Disabled controls are neither validated nor sent.
        c.disabled = !on;
        c.required = required;
        if (!on) setError(c, '');
      });
      const label = wrap.querySelector('label[data-label-group]');
      if (label) label.textContent = kind === 'group' ? label.dataset.labelGroup : label.dataset.label;
    });
  }

  // --- Errors and status ---
  function setError(control, message) {
    const box = document.getElementById(control.id + '-error');
    if (!box) return;
    box.textContent = message;
    box.hidden = !message;
    if (message) control.setAttribute('aria-invalid', 'true');
    else control.removeAttribute('aria-invalid');
  }

  function setStatus(message, type) {
    if (!statusEl) return;
    statusEl.textContent = message || '';
    statusEl.className = 'eq-status' + (type ? ' eq-status--' + type : '');
  }

  function labelText(control) {
    const label = form.querySelector('label[for="' + control.id + '"]');
    return label ? label.textContent.replace(/\(optional\)/i, '').trim().toLowerCase() : 'this field';
  }

  /** The same rules as the server (src/lib/enquiry.ts). Returns the controls with an error. */
  function validate() {
    const bad = [];
    const today = todayIndia();
    const check = function (c, message) {
      setError(c, message);
      if (message) bad.push(c);
    };

    const name = field('name');
    check(name, name.value.trim().length < 2 ? 'Please enter your name.' : '');

    const phone = field('phone');
    const digits = phone.value.replace(/[\s\-().]/g, '');
    check(
      phone,
      !digits ? 'Please enter your phone number.' : /^(?:\+?91|0)?\d{10}$/.test(digits) ? '' : 'Enter a 10-digit Indian mobile number (optionally with +91).'
    );

    check(service, service.value ? '' : 'Please choose a service.');

    form.querySelectorAll('[data-show]:not([hidden]) input, [data-show]:not([hidden]) select').forEach(function (c) {
      const v = c.value.trim();
      let message = '';
      if (!v) {
        if (c.required) message = (c.type === 'date' ? 'Please choose the ' : 'Please enter the ') + labelText(c) + '.';
      } else if (c.type === 'date') {
        if (v < today) message = 'The ' + labelText(c) + ' cannot be in the past.';
      } else if (c.type === 'number') {
        const n = Number(v);
        if (!Number.isInteger(n) || n < Number(c.min) || n > Number(c.max)) message = 'Enter a number from ' + c.min + ' to ' + c.max + '.';
      } else if (c.name === 'flight_number') {
        if (!/^[A-Za-z0-9][A-Za-z0-9 -]{1,11}$/.test(v)) message = 'Enter a flight number such as 6E 7134.';
      } else if (c.type === 'text' && v.length < 2) {
        message = 'Please enter a valid ' + labelText(c) + '.';
      }
      check(c, message);
    });

    const d = field('travel_date');
    const r = field('return_date');
    if (r && !r.disabled && r.value && d && d.value && r.value < d.value && !r.hasAttribute('aria-invalid')) {
      check(r, 'The return date must be on or after the travel date.');
    }
    return bad;
  }

  // --- Sending ---
  function setBusy(on) {
    if (!submitBtn) return;
    submitBtn.disabled = on;
    submitBtn.setAttribute('aria-busy', on ? 'true' : 'false');
    if (submitLabel) submitLabel.textContent = on ? 'Sending…' : 'Send Enquiry';
    if (submitIcon) submitIcon.className = on ? 'fas fa-spinner fa-spin' : 'fas fa-paper-plane';
  }

  function payload() {
    const data = {};
    new FormData(form).forEach(function (value, key) {
      data[key] = typeof value === 'string' ? value.trim() : '';
    });
    data.page = window.location.pathname;
    return data;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy || sent) return;
    setStatus('');
    const bad = validate();
    if (bad.length) {
      setStatus('Please check the highlighted fields.', 'error');
      bad[0].focus();
      return;
    }
    busy = true;
    setBusy(true);
    fetch('/api/enquiry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(payload()),
    })
      .then(function (res) {
        return res
          .json()
          .catch(function () {
            return {};
          })
          .then(function (data) {
            return { ok: res.ok && data.ok === true, data: data };
          });
      })
      .then(function (result) {
        if (result.ok) {
          sent = true;
          if (submitLabel) submitLabel.textContent = 'Sent';
          if (submitIcon) submitIcon.className = 'fas fa-check';
          setStatus('Thank you, we will contact you shortly.', 'ok');
          closeTimer = window.setTimeout(closeModal, 2600);
          return;
        }
        const errors = (result.data && result.data.errors) || {};
        let first = null;
        Object.keys(errors).forEach(function (name) {
          const c = field(name);
          if (c && c.id) {
            setError(c, errors[name]);
            if (!first) first = c;
          }
        });
        setStatus((result.data && result.data.message) || 'Sorry, we could not send your enquiry. Please try again, or WhatsApp us.', 'error');
        busy = false;
        setBusy(false);
        if (first) first.focus();
      })
      .catch(function () {
        setStatus('We could not reach our server. Please check your connection and try again, or WhatsApp us.', 'error');
        busy = false;
        setBusy(false);
      });
  });

  // --- WhatsApp Us: the same details as a pre-filled message ---
  function value(name) {
    const c = field(name);
    if (!c || c.disabled) return '';
    if (c instanceof RadioNodeList) return c.value || '';
    return (c.value || '').trim();
  }

  function whatsappMessage() {
    const lines = [];
    const add = function (label, v) {
      if (v) lines.push('• *' + label + ':* ' + v);
    };
    add('Name', value('name'));
    add('Phone', value('phone'));
    add('Service', value('service'));
    const pickup = value('pickup');
    const drop = value('drop');
    if (pickup && drop) add('Route', pickup + ' → ' + drop);
    else {
      add('Pickup', pickup);
      add('Drop', drop);
    }
    add('Destination / Package', value('destination'));
    const date = value('travel_date');
    const time = value('travel_time');
    if (date) add('Travel Date', date + (time ? ' at ' + time : ''));
    else add('Pickup Time', time);
    add('Return Date', value('return_date'));
    add('Days', value('days'));
    add('Passengers', value('passengers'));
    const adults = value('adults');
    const children = value('children');
    if (adults || children) add('Travellers', [adults && adults + ' adult(s)', children && children + ' child(ren)'].filter(Boolean).join(', '));
    const vehicle = value('vehicle');
    add('Vehicle', vehicle === 'Any vehicle' ? '' : vehicle);
    add('Flight', value('flight_number'));
    add('Message', value('message'));
    if (!lines.length) return '';
    add('Contact me by', value('contact_method'));
    return 'Hi Kumaran Elite Travels, I would like to enquire.\n\n*Enquiry Details:*\n' + lines.join('\n');
  }

  if (waBtn && WA_NUMBER) {
    waBtn.addEventListener('click', function () {
      const text = whatsappMessage();
      // Updated before the browser follows the link, so it opens with the current details.
      waBtn.setAttribute('href', text ? 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(text) : waDefaultHref);
    });
  }

  // --- Prefill from the button that opened the popup ---
  function matchService(name) {
    const n = (name || '').trim().toLowerCase();
    if (!n || !service) return null;
    return (
      Array.prototype.find.call(service.options, function (o) {
        if (!o.value) return false;
        const aliases = (o.dataset.aliases || '').toLowerCase().split('|');
        return o.value.toLowerCase() === n || o.text.trim().toLowerCase() === n || aliases.indexOf(n) !== -1;
      }) || null
    );
  }

  function applyPreset(preset) {
    const o = matchService(preset.service);
    if (o) service.value = o.value;
    applyKind();
    if (preset.message) {
      const msg = field('message');
      if (msg && !msg.value.trim()) msg.value = preset.message;
    }
    if (preset.item) {
      const item = preset.item.trim().toLowerCase();
      const vehicle = field('vehicle');
      if (vehicle && !vehicle.disabled) {
        const v = Array.prototype.find.call(vehicle.options, function (opt) {
          const t = opt.value.toLowerCase();
          return t === item || t.indexOf(item + ' (') === 0;
        });
        if (v) vehicle.value = v.value;
      }
      const dest = field('destination');
      if (dest && !dest.disabled && !dest.value.trim()) dest.value = preset.item.trim();
    }
  }

  // --- Open, close, focus ---
  function focusables() {
    return Array.prototype.filter.call(
      modal.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled])'),
      function (c) {
        return c.getClientRects().length > 0 && !(c.type === 'radio' && !c.checked);
      }
    );
  }

  function openModal(preset, trigger) {
    window.clearTimeout(closeTimer);
    if (sent) resetForm();
    lastTrigger = trigger || document.activeElement;
    if (preset) applyPreset(preset);
    else applyKind();
    updateDateLimits();
    backdrop.inert = false;
    backdrop.removeAttribute('inert');
    backdrop.classList.add('active');
    document.body.style.overflow = 'hidden';
    window.requestAnimationFrame(function () {
      const first = field('name');
      if (first) first.focus();
    });
  }

  function closeModal() {
    if (!backdrop.classList.contains('active')) return;
    window.clearTimeout(closeTimer);
    backdrop.classList.remove('active');
    backdrop.inert = true;
    backdrop.setAttribute('inert', '');
    document.body.style.overflow = '';
    if (sent) resetForm();
    const back = lastTrigger;
    lastTrigger = null;
    if (back && document.contains(back) && typeof back.focus === 'function') back.focus();
  }

  function resetForm() {
    form.reset();
    form.querySelectorAll('[aria-invalid]').forEach(function (c) {
      setError(c, '');
    });
    setStatus('');
    sent = false;
    busy = false;
    setBusy(false);
    if (waBtn) waBtn.setAttribute('href', waDefaultHref);
    applyKind();
  }

  window.openEnquiryModal = function (service, message, item) {
    openModal({ service: service, message: message, item: item });
  };
  window.closeEnquiryModal = closeModal;

  if (sideTab) {
    sideTab.addEventListener('click', function () {
      openModal(null, sideTab);
    });
  }
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  backdrop.addEventListener('click', function (e) {
    if (e.target === backdrop) closeModal();
  });

  document.addEventListener('keydown', function (e) {
    if (!backdrop.classList.contains('active')) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeModal();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = focusables();
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (!modal.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    } else if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  // Buttons anywhere on the page: <button data-enquire-service="…" data-enquire-msg="…" data-enquire-item="…">
  document.addEventListener('click', function (e) {
    const trigger = e.target.closest && e.target.closest('[data-enquire-service], [data-enquire-msg]');
    if (!trigger) return;
    e.preventDefault();
    openModal(
      {
        service: trigger.getAttribute('data-enquire-service') || '',
        message: trigger.getAttribute('data-enquire-msg') || '',
        item: trigger.getAttribute('data-enquire-item') || '',
      },
      trigger
    );
  });

  service.addEventListener('change', function () {
    applyKind();
    setError(service, '');
    setStatus('');
  });
  form.addEventListener('input', function (e) {
    const c = e.target;
    if (c && c.id && c.hasAttribute('aria-invalid')) setError(c, '');
    if (c && c.name === 'travel_date') updateDateLimits();
  });

  applyKind();
})();
