'use client';
import { useId, useState } from 'react';
import { usePhonesSaved } from './PhoneSync';
import { contrastRatio } from '@/lib/hero';
import { DEFAULT_TOPBAR_BG, TOPBAR_PRESETS, parsePhone, parseSiteSettingsInput, topbarColors, type SettingsErrors } from '@/lib/site-settings';
import { AdminIcon } from './AdminIcon';
import { ToastRegion, useToast } from './Toast';

const HEX = /^#[0-9a-f]{6}$/i;

interface Props {
  initialBg: string;
  /** contact_info.phones[0].display and [1].display ('' when missing). */
  initialPrimary: string;
  initialSecondary: string;
}

/**
 * The top bar above the website's menu: its two phone numbers (the first two entries of the
 * Contact phone list, shared with the footer and Contact page) and its background colour, with a
 * live preview. Saved through /api/admin/site-settings (admin session + same-origin check).
 */
export function TopBarEditor({ initialBg, initialPrimary, initialSecondary }: Props) {
  const id = useId();
  const phonesSaved = usePhonesSaved();
  const [hex, setHex] = useState(initialBg);
  const [primary, setPrimary] = useState(initialPrimary);
  const [secondary, setSecondary] = useState(initialSecondary);
  const [serverErrors, setServerErrors] = useState<SettingsErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const { toast, setToast, close } = useToast();

  const validHex = HEX.test(hex.trim());
  const colors = topbarColors(validHex ? hex.trim() : DEFAULT_TOPBAR_BG);
  const ratio = contrastRatio(colors.bg, colors.text);
  const textName = colors.text === '#ffffff' ? 'White' : colors.text === '#000000' ? 'Black' : 'Dark gray (the original look)';

  // Inline errors as the admin types (empty primary only after a save attempt).
  const p1Error = primary.trim() ? parsePhone(primary).error : submitted ? 'Enter the primary phone number.' : undefined;
  const p2Error = secondary.trim() ? parsePhone(secondary).error : undefined;
  const hexError = validHex ? undefined : 'Enter a colour as #RRGGBB, e.g. #ffffff.';
  const errors = { phone_primary: p1Error ?? serverErrors.phone_primary, phone_secondary: p2Error ?? serverErrors.phone_secondary, topbar_bg: hexError ?? serverErrors.topbar_bg };

  const shownPrimary = parsePhone(primary).phone?.display ?? primary.trim();
  const shownSecondary = parsePhone(secondary).phone?.display ?? secondary.trim();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    const payload = { topbar_bg: hex.trim(), phone_primary: primary, phone_secondary: secondary };
    const check = parseSiteSettingsInput(payload);
    if (Object.keys(check.errors).length) {
      setServerErrors(check.errors);
      setToast({ ok: false, text: 'Not saved — please fix the highlighted fields.' });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/site-settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; errors?: SettingsErrors };
      if (res.ok && data.ok) {
        setServerErrors({});
        setSubmitted(false);
        // Show the cleaned values, and reload the page data so the Contact details form above
        // shows the same numbers (it edits the same list).
        if (check.phones) {
          setPrimary(check.phones.primary.display);
          setSecondary(check.phones.secondary?.display ?? '');
        }
        setHex(check.data.topbar_bg);
        setToast({ ok: true, text: data.message ?? 'Saved.' });
        phonesSaved();
      } else if (res.status === 401) {
        setToast({ ok: false, text: 'Your session has expired. Sign in again in another tab, then save.' });
      } else {
        setServerErrors(data.errors ?? {});
        setToast({ ok: false, text: data.message ?? `Not saved (${res.status}).` });
      }
    } catch {
      setToast({ ok: false, text: 'Could not reach the server. Check your connection and try again.' });
    } finally {
      setSaving(false);
    }
  }

  const describe = (...ids: (string | false | undefined)[]) => ids.filter(Boolean).join(' ') || undefined;

  return (
    <form className="adm-form" noValidate onSubmit={save}>
      <div className="adm-field adm-field--short">
        <label htmlFor={`${id}-p1`}>
          Primary phone number<span className="adm-req"> *</span>
        </label>
        <input
          id={`${id}-p1`}
          className="adm-input"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          value={primary}
          onChange={(e) => setPrimary(e.target.value)}
          aria-invalid={errors.phone_primary ? true : undefined}
          aria-describedby={describe(`${id}-phones-help`, errors.phone_primary && `${id}-p1-err`)}
        />
        {errors.phone_primary ? (
          <span className="adm-error" id={`${id}-p1-err`}>
            {errors.phone_primary}
          </span>
        ) : null}
      </div>
      <div className="adm-field adm-field--short">
        <label htmlFor={`${id}-p2`}>
          Additional phone number <span className="adm-optional">(optional)</span>
        </label>
        <input
          id={`${id}-p2`}
          className="adm-input"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          value={secondary}
          onChange={(e) => setSecondary(e.target.value)}
          aria-invalid={errors.phone_secondary ? true : undefined}
          aria-describedby={describe(`${id}-phones-help`, errors.phone_secondary && `${id}-p2-err`)}
        />
        {errors.phone_secondary ? (
          <span className="adm-error" id={`${id}-p2-err`}>
            {errors.phone_secondary}
          </span>
        ) : null}
      </div>
      <p className="adm-help" id={`${id}-phones-help`}>
        Used in the top bar, footer and contact page (they are the first two numbers of the Phone numbers list above). Digits and spaces, optionally starting
        with +, 7 to 15 digits. Leave the additional number empty to show only one.
      </p>

      <div className="adm-field">
        <label htmlFor={`${id}-hex`}>Background colour</label>
        <div className="adm-color-row">
          <input
            type="color"
            className="adm-color-swatch"
            aria-label="Pick a background colour"
            value={colors.bg}
            onChange={(e) => setHex(e.target.value)}
          />
          <input
            id={`${id}-hex`}
            className="adm-input adm-input--narrow"
            value={hex}
            maxLength={7}
            spellCheck={false}
            autoComplete="off"
            aria-invalid={errors.topbar_bg ? true : undefined}
            aria-describedby={describe(`${id}-hex-help`, errors.topbar_bg && `${id}-hex-err`)}
            onChange={(e) => setHex(e.target.value)}
          />
          <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => setHex(DEFAULT_TOPBAR_BG)}>
            Reset to default
          </button>
        </div>
        <div className="adm-presets" role="group" aria-label="Quick colours">
          {TOPBAR_PRESETS.map((p) => (
            <button
              key={p.hex}
              type="button"
              className="adm-preset"
              aria-pressed={colors.bg === p.hex}
              title={`${p.label} (${p.hex})`}
              onClick={() => setHex(p.hex)}
            >
              <span className="adm-preset-dot" style={{ background: p.hex }} aria-hidden="true" />
              {p.label}
            </button>
          ))}
        </div>
        <span className="adm-help" id={`${id}-hex-help`}>
          Hex colour, #RRGGBB. Default is white ({DEFAULT_TOPBAR_BG}). The text and icon colour is chosen automatically so it stays readable.
        </span>
        {errors.topbar_bg ? (
          <span className="adm-error" id={`${id}-hex-err`}>
            {errors.topbar_bg}
          </span>
        ) : null}
      </div>

      <div className="adm-field">
        <span className="adm-legend" id={`${id}-pv`}>
          Preview
        </span>
        <div className="adm-topbar-preview" role="img" aria-labelledby={`${id}-pv`} aria-describedby={`${id}-pv-note`} style={{ background: colors.bg, color: colors.text }}>
          <span className="adm-topbar-preview-phones">
            <span className="adm-topbar-preview-link">
              <span style={{ color: colors.icon }}>
                <AdminIcon name="phone" size={18} className="adm-topbar-preview-icon" />
              </span>
              <span>{shownPrimary || 'Primary number'}</span>
            </span>
            {shownSecondary ? (
              <>
                <span className="adm-topbar-preview-sep" />
                <span className="adm-topbar-preview-link">{shownSecondary}</span>
              </>
            ) : null}
          </span>
          <span className="adm-topbar-preview-link">
            <span style={{ color: colors.icon }}>
              <AdminIcon name="headset" size={18} className="adm-topbar-preview-icon" />
            </span>
            <span>Contact Us</span>
          </span>
        </div>
        <span className="adm-help" id={`${id}-pv-note`}>
          Text and icons: {textName} — contrast {ratio.toFixed(1)}:1 (at least 4.5:1). Shown on screens 1024 px and wider. Updates as you type; not live until you
          save.
        </span>
      </div>

      <div className="adm-actions">
        <button type="submit" className="adm-btn" disabled={saving} aria-busy={saving}>
          {saving ? 'Saving…' : 'Save top bar'}
        </button>
      </div>
      <ToastRegion toast={toast} onClose={close} />
    </form>
  );
}
