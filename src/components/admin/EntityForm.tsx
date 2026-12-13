'use client';
import Link from 'next/link';
import { useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { requiredMessage, type Field, type FieldErrors, type FormValues } from '@/lib/admin/fields';
import type { ActionState } from '@/lib/admin/actions';
import { ImageInput } from './ImageInput';
import { ImagesInput, ListInput, RowsInput } from './ListInputs';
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
  /** Shows a "Cancel" link next to the save button. */
  cancelHref?: string;
  /** Prefix for element ids — must differ between forms on the same page. */
  idPrefix?: string;
}

type InputField = Exclude<Field, { kind: 'section' }>;

const MISSING = 'Some details are missing or need a change. Please check the fields marked in red.';

/** True when a required field has nothing in it (same rule as the server). */
function isEmpty(f: InputField, data: FormData): boolean {
  const text = (name: string) => String(data.get(name) ?? '').trim();
  const any = (name: string) => data.getAll(name).some((v) => String(v).trim() !== '');
  switch (f.kind) {
    case 'checkbox':
      return false;
    case 'tags':
    case 'list':
    case 'images':
      return !any(f.name);
    case 'rows':
      return !f.keys.filter((k) => !k.hidden).some((k) => any(`${f.name}.${k.key}`));
    case 'cta':
      return !text(`${f.name}.label`);
    default:
      return !text(f.name);
  }
}

export function EntityForm({ fields, initial, action, submitLabel = 'Save changes', flash, previewUrl, extraActions, cancelHref, idPrefix = 'f' }: Props) {
  const [state, formAction] = useActionState(action, {});
  const formRef = useRef<HTMLFormElement>(null);
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  const values = state.values ?? initial;
  const errors: FieldErrors = { ...(state.errors ?? {}), ...clientErrors };
  const { toast, setToast, close } = useToast();

  // The result also shows as a toast near the save button (the message above the form stays).
  useEffect(() => {
    if (state.message) setToast({ ok: state.ok === true, text: state.message });
  }, [state, setToast]);

  // Required fields are checked here first: nothing is sent while one is empty, and what was typed stays.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    const data = new FormData(e.currentTarget);
    const missing: FieldErrors = {};
    for (const f of fields) if (f.kind !== 'section' && f.required && isEmpty(f, data)) missing[f.name] = requiredMessage(f);
    setClientErrors(missing);
    const names = Object.keys(missing);
    if (!names.length) return;
    e.preventDefault();
    setToast({ ok: false, text: MISSING });
    const box = e.currentTarget.querySelector<HTMLElement>(`[data-field="${CSS.escape(names[0])}"]`);
    box?.scrollIntoView({ block: 'center' });
    box?.querySelector<HTMLElement>('input:not([type=hidden]):not([type=file]), textarea, select, button, label.adm-btn')?.focus({ preventScroll: true });
  }

  // Typing in a field clears its "missing" message.
  function onEdit(e: FormEvent<HTMLFormElement>) {
    const box = (e.target as HTMLElement).closest<HTMLElement>('[data-field]');
    const name = box?.dataset.field;
    if (name && clientErrors[name]) setClientErrors(({ [name]: _gone, ...rest }) => (void _gone, rest));
  }

  const message = Object.keys(clientErrors).length ? { ok: false, text: MISSING } : state.message ? { ok: state.ok === true, text: state.message } : flash ? { ok: true, text: flash } : null;

  const form = (
    // key: re-mount after every response so inputs show the saved (or re-submitted) values.
    <form key={state.nonce ?? 0} data-nonce={state.nonce ?? 0} ref={formRef} action={formAction} onSubmit={onSubmit} onInput={onEdit} onChange={onEdit} className="adm-form adm-form--simple" noValidate>
      {message ? (
        <div className={`adm-flash ${message.ok ? 'adm-flash--ok' : 'adm-flash--err'}`} role={message.ok ? 'status' : 'alert'}>
          {message.text}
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
        {cancelHref ? (
          <Link href={cancelHref} className="adm-btn adm-btn--ghost">
            Cancel
          </Link>
        ) : null}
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

/** "Required" or "Optional", next to every label. */
function Badge({ required }: { required?: boolean }) {
  return required ? <span className="adm-need adm-need--req">Required</span> : <span className="adm-need adm-need--opt">Optional</span>;
}

function FieldInput({ field: f, values, error, idPrefix }: { field: InputField; values: FormValues; error?: string; idPrefix: string }) {
  const id = `${idPrefix}-${f.name.replace(/[^a-z0-9]/gi, '-')}`;
  const value = values[f.name];
  const text = typeof value === 'string' ? value : '';
  const describedBy = [f.help ? `${id}-help` : '', error ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined;
  const common = { id, name: f.name, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy };
  const label = (
    <label htmlFor={id}>
      {f.label}
      <Badge required={f.required} />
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
  const box = (children: ReactNode, className = 'adm-field') => (
    <div className={className} data-field={f.name}>
      {children}
    </div>
  );

  switch (f.kind) {
    case 'checkbox':
      return box(
        <>
          <label className="adm-check adm-switch">
            <input type="checkbox" role="switch" name={f.name} defaultChecked={value === true} aria-describedby={describedBy} /> <span>{f.label}</span>
            <Badge required={f.required} />
          </label>
          {foot}
        </>,
      );
    case 'select': {
      // An edited record may hold a value that is not one of the options: keep offering it.
      const options = f.keepCurrent && text && !f.options.some((o) => o.value === text) ? [...f.options, { value: text, label: text }] : f.options;
      return box(
        <>
          {label}
          <select {...common} className="adm-input" defaultValue={text}>
            {f.nullable ? <option value="">— none —</option> : f.prompt ? <option value="">{f.prompt}</option> : null}
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {foot}
        </>,
      );
    }
    case 'tags': {
      const picked = text.split('\n');
      return (
        <fieldset className="adm-field adm-fieldset" aria-describedby={describedBy} data-field={f.name} aria-invalid={error ? true : undefined}>
          <legend className="adm-legend">
            {f.label}
            <Badge required={f.required} />
          </legend>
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
    case 'list':
      return box(
        <>
          <span className="adm-legend" id={`${id}-label`}>
            {f.label}
            <Badge required={f.required} />
          </span>
          <ListInput id={id} name={f.name} label={f.label} value={text} multiline={f.multiline} addLabel={f.addLabel} max={f.max} describedBy={describedBy} invalid={!!error} />
          {foot}
        </>,
      );
    case 'rows':
      return box(
        <>
          <span className="adm-legend">
            {f.label}
            <Badge required={f.required} />
          </span>
          <RowsInput id={id} name={f.name} label={f.addLabel?.replace(/^Add (a |an )?/i, '').replace(/^./, (c) => c.toUpperCase()) || 'Item'} value={text} keys={f.keys} addLabel={f.addLabel} describedBy={describedBy} invalid={!!error} />
          {foot}
        </>,
      );
    case 'images':
      return box(
        <>
          <span className="adm-legend">
            {f.label}
            <Badge required={f.required} />
          </span>
          <ImagesInput id={id} name={f.name} label={f.label} value={text} describedBy={describedBy} />
          {foot}
        </>,
      );
    case 'cta': {
      // Text and link only. The icon and an "open the enquiry form" setting are kept as they are.
      const sub = (k: string) => (values[`${f.name}.${k}`] as string) ?? '';
      const opensForm = !sub('href') && !!sub('enquire_service');
      return (
        <fieldset className="adm-fieldset" aria-describedby={describedBy} data-field={f.name}>
          <legend className="adm-legend">
            {f.label}
            <Badge required={f.required} />
          </legend>
          <input type="hidden" name={`${f.name}.icon`} value={sub('icon')} />
          <input type="hidden" name={`${f.name}.enquire_service`} value={sub('enquire_service')} />
          <input type="hidden" name={`${f.name}.enquire_message`} value={sub('enquire_message')} />
          <div className="adm-fieldset-grid">
            <div className="adm-field">
              <label htmlFor={`${id}-label`}>Button text</label>
              <input id={`${id}-label`} name={`${f.name}.label`} className="adm-input" defaultValue={sub('label')} placeholder={f.required ? '' : 'Leave empty for no button'} />
            </div>
            <div className="adm-field">
              <label htmlFor={`${id}-href`}>Opens this page</label>
              <input id={`${id}-href`} name={`${f.name}.href`} className="adm-input" defaultValue={sub('href')} placeholder="/contact or https://…" />
            </div>
          </div>
          <span className="adm-help">
            {opensForm ? 'This button opens the enquiry form. Add a page link only if it should open a page instead.' : 'A page on this website, such as /contact or /packages, or a full web address.'}
          </span>
          {error ? <span className="adm-error">{error}</span> : null}
        </fieldset>
      );
    }
    case 'image':
      return box(
        <>
          {label}
          <ImageInput {...common} defaultValue={text} />
          {foot}
        </>,
      );
    case 'textarea':
    case 'lines':
    case 'pipe': {
      const rows = f.kind === 'textarea' ? (f.rows ?? 4) : Math.min(12, Math.max(3, text.split('\n').length + 1));
      return box(
        <>
          {label}
          <textarea {...common} className="adm-input" rows={rows} defaultValue={text} placeholder={f.placeholder} />
          {foot}
        </>,
      );
    }
    default: {
      const type = f.kind === 'number' ? 'number' : f.kind === 'email' ? 'email' : f.kind === 'datetime' ? 'datetime-local' : f.kind === 'color' ? 'color' : 'text';
      return box(
        <>
          {label}
          <input
            {...common}
            type={type}
            className={`adm-input${f.kind === 'number' ? ' adm-input--narrow' : ''}`}
            defaultValue={text}
            placeholder={f.placeholder}
            inputMode={f.kind === 'number' ? 'numeric' : undefined}
            step={f.kind === 'number' && !f.integer ? 'any' : undefined}
            maxLength={f.kind === 'text' ? f.max : undefined}
          />
          {foot}
        </>,
      );
    }
  }
}
