'use client';
import { useActionState, useEffect, useRef, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import type { Field, FormValues } from '@/lib/admin/fields';
import type { ActionState } from '@/lib/admin/actions';
import { ImageInput } from './ImageInput';
import { LivePreview } from './LivePreview';
import { ToastRegion, useToast } from './Toast';

interface Props {
  fields: Field[];
  initial: FormValues;
  action: (prev: ActionState, form: FormData) => Promise<ActionState>;
  submitLabel?: string;
  flash?: string;
  /** POST endpoint that renders a preview of the public page from the form's current values. */
  previewUrl?: string;
  extraActions?: ReactNode;
  /** Prefix for element ids — must differ between forms on the same page. */
  idPrefix?: string;
}

export function EntityForm({ fields, initial, action, submitLabel = 'Save changes', flash, previewUrl, extraActions, idPrefix = 'f' }: Props) {
  const [state, formAction] = useActionState(action, {});
  const formRef = useRef<HTMLFormElement>(null);
  const values = state.values ?? initial;
  const errors = state.errors ?? {};
  const { toast, setToast, close } = useToast();

  // The result also shows as a toast near the save button (the message above the form stays).
  useEffect(() => {
    if (state.message) setToast({ ok: state.ok === true, text: state.message });
  }, [state, setToast]);

  const form = (
    // key: re-mount after every response so inputs show the saved (or re-submitted) values.
    <form key={state.nonce ?? 0} ref={formRef} action={formAction} className="adm-form" noValidate>
      {state.message ? (
        <div className={`adm-flash ${state.ok ? 'adm-flash--ok' : 'adm-flash--err'}`} role={state.ok ? 'status' : 'alert'}>
          {state.message}
        </div>
      ) : flash ? (
        <div className="adm-flash adm-flash--ok" role="status">
          {flash}
        </div>
      ) : null}
      {fields.map((f, i) =>
        f.kind === 'section' ? (
          <div key={`s${i}`}>
            <h2 className="adm-section">{f.label}</h2>
            {f.help ? <p className="adm-help">{f.help}</p> : null}
          </div>
        ) : (
          <FieldInput key={f.name} field={f} values={values} error={errors[f.name]} idPrefix={idPrefix} />
        ),
      )}
      <div className="adm-actions">
        <SubmitButton label={submitLabel} />
        {extraActions}
      </div>
      {/* silent: the message above the form is already announced to screen readers. */}
      <ToastRegion toast={toast} onClose={close} silent />
    </form>
  );

  if (!previewUrl) return form;
  return (
    <div className="adm-split">
      <div>{form}</div>
      <LivePreview formRef={formRef} url={previewUrl} version={state.nonce ?? 0} />
    </div>
  );
}

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="adm-btn" disabled={pending} aria-busy={pending}>
      {pending ? 'Saving…' : label}
    </button>
  );
}

function FieldInput({ field: f, values, error, idPrefix }: { field: Exclude<Field, { kind: 'section' }>; values: FormValues; error?: string; idPrefix: string }) {
  const id = `${idPrefix}-${f.name.replace(/[^a-z0-9]/gi, '-')}`;
  const value = values[f.name];
  const text = typeof value === 'string' ? value : '';
  const describedBy = [f.help ? `${id}-help` : '', error ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined;
  const common = { id, name: f.name, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy };
  const label = (
    <label htmlFor={id}>
      {f.label}
      {f.required ? <span className="adm-req"> *</span> : null}
    </label>
  );
  const foot = (
    <>
      {f.help ? (
        <span className="adm-help" id={`${id}-help`}>
          {f.help}
        </span>
      ) : null}
      {error ? (
        <span className="adm-error" id={`${id}-err`}>
          {error}
        </span>
      ) : null}
    </>
  );

  switch (f.kind) {
    case 'checkbox':
      return (
        <div className="adm-field">
          <label className="adm-check">
            <input type="checkbox" name={f.name} defaultChecked={value === true} aria-describedby={describedBy} /> {f.label}
          </label>
          {foot}
        </div>
      );
    case 'select':
      return (
        <div className="adm-field">
          {label}
          <select {...common} className="adm-input" defaultValue={text}>
            {f.nullable ? <option value="">— none —</option> : null}
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {foot}
        </div>
      );
    case 'tags': {
      const picked = text.split('\n');
      return (
        <fieldset className="adm-field adm-fieldset" aria-describedby={describedBy}>
          <legend className="adm-legend">{f.label}</legend>
          <input type="hidden" name={`${f.name}.order`} value={text} />
          <div className="adm-tags">
            {f.options.map((o) => (
              <label key={o.value} className="adm-check">
                <input type="checkbox" name={f.name} value={o.value} defaultChecked={picked.includes(o.value)} /> {o.label}
              </label>
            ))}
          </div>
          {foot}
        </fieldset>
      );
    }
    case 'cta': {
      const sub = (k: string) => (values[`${f.name}.${k}`] as string) ?? '';
      const input = (k: string, l: string, placeholder?: string) => (
        <div className="adm-field">
          <label htmlFor={`${id}-${k}`}>{l}</label>
          <input id={`${id}-${k}`} name={`${f.name}.${k}`} className="adm-input" defaultValue={sub(k)} placeholder={placeholder} />
        </div>
      );
      return (
        <fieldset className="adm-fieldset" aria-describedby={describedBy}>
          <legend className="adm-legend">
            {f.label}
            {f.required ? <span className="adm-req"> *</span> : null}
          </legend>
          <div className="adm-fieldset-grid">
            {input('label', 'Button text', f.required ? '' : 'Leave empty for no button')}
            {input('href', 'Link', '/contact, #section or https://…')}
            {input('enquire_service', 'Or open the enquiry form for service')}
            {input('icon', 'Icon (optional)', 'fas fa-arrow-right')}
          </div>
          {input('enquire_message', 'Enquiry form message (optional)')}
          <span className="adm-help">Give either a link, or a service name to open the enquiry form pre-filled.</span>
          {error ? <span className="adm-error">{error}</span> : null}
        </fieldset>
      );
    }
    case 'image':
      return (
        <div className="adm-field">
          {label}
          <ImageInput {...common} defaultValue={text} />
          {foot}
        </div>
      );
    case 'textarea':
    case 'lines':
    case 'pipe': {
      const rows = f.kind === 'textarea' ? (f.rows ?? 4) : Math.min(12, Math.max(3, text.split('\n').length + 1));
      return (
        <div className="adm-field">
          {label}
          <textarea {...common} className="adm-input" rows={rows} defaultValue={text} required={f.required} />
          {foot}
        </div>
      );
    }
    default: {
      const type = f.kind === 'number' ? 'number' : f.kind === 'email' ? 'email' : f.kind === 'datetime' ? 'datetime-local' : f.kind === 'color' ? 'color' : 'text';
      return (
        <div className="adm-field">
          {label}
          <input
            {...common}
            type={type}
            className="adm-input"
            defaultValue={text}
            required={f.required}
            step={f.kind === 'number' && !f.integer ? 'any' : undefined}
            maxLength={f.kind === 'text' ? f.max : undefined}
          />
          {foot}
        </div>
      );
    }
  }
}
