// Ricevute ed email › Campi (pacchetto D-6, RCF-13): campi del documento e righe fisse in tabella.
// Tutto resta nel modulo finché non si preme «Salva le modifiche» (prima alcune aggiunte si salvavano subito e
// le modifiche no); togliere un campo o una riga ha «Annulla».
import { useRef, useState, type FormEvent, type JSX } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type {
  ReceiptCustomLine,
  ReceiptDynamicField,
  ReceiptDynamicFieldPosition,
  ReceiptDynamicFieldType,
  ReceiptTemplateConfig,
} from '../types';
import { RECEIPT_CUSTOM_LINE_SUGGESTIONS, SUGGESTED_DYNAMIC_FIELDS } from '../utils/formAndReceiptTemplates';
import { newId } from '../utils/ids';
import { Button, IconButton } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { useToast } from '../ui/Toast';
import { useFocusFirstError } from '../events/formParts';
import { t, type MessageKey } from '../i18n';
import {
  buildDynamicField,
  parseOptions,
  validateCustomLine,
  validateNewDynamicField,
  type DynamicFieldDraft,
} from './receiptSettingsPage';

const POSITIONS: readonly ReceiptDynamicFieldPosition[] = ['header_box', 'table_row', 'footer_box'];
const TYPES: readonly ReceiptDynamicFieldType[] = [
  'auto_variable',
  'editable_text',
  'editable_select',
  'editable_date',
];
const GROUP_CLASS = 'flex flex-col gap-3 rounded-card border border-border p-4';
const CHIP_CLASS =
  'inline-flex min-h-11 items-center gap-2 rounded-control border border-border bg-surface-muted px-3 text-sm font-medium';

const EMPTY_DRAFT: DynamicFieldDraft = {
  label: '',
  template: '{{cf_socio}}',
  type: 'auto_variable',
  position: 'table_row',
  optionsText: '',
};

export interface ReceiptFieldsTabProps {
  config: ReceiptTemplateConfig;
  onChange(update: (c: ReceiptTemplateConfig) => ReceiptTemplateConfig): void;
}

export function ReceiptFieldsTab({ config, onChange }: ReceiptFieldsTabProps): JSX.Element {
  const toast = useToast();
  const fields = config.dynamicFields ?? [];
  const setFields = (update: (f: ReceiptDynamicField[]) => ReceiptDynamicField[]) =>
    onChange((c) => ({ ...c, dynamicFields: update(c.dynamicFields ?? []) }));
  const patchField = (id: string, patch: Partial<ReceiptDynamicField>) =>
    setFields((list) => list.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  const setLines = (update: (l: ReceiptCustomLine[]) => ReceiptCustomLine[]) =>
    onChange((c) => ({ ...c, customLines: update(c.customLines) }));

  const [draft, setDraft] = useState<DynamicFieldDraft>(EMPTY_DRAFT);
  const [draftErrors, setDraftErrors] = useState<{ label?: MessageKey; options?: MessageKey }>({});
  const fieldFormRef = useRef<HTMLFormElement>(null);
  const [fieldAttempt, setFieldAttempt] = useState(0);
  useFocusFirstError(fieldFormRef, fieldAttempt);

  const [line, setLine] = useState({ label: '', value: '' });
  const [lineErrors, setLineErrors] = useState<{ label?: MessageKey; value?: MessageKey }>({});
  const lineFormRef = useRef<HTMLFormElement>(null);
  const [lineAttempt, setLineAttempt] = useState(0);
  useFocusFirstError(lineFormRef, lineAttempt);

  const addField = (field: ReceiptDynamicField) => {
    setFields((list) => [...list, field]);
    toast.show({ message: t('settings.receipts.fields.added', { label: field.label }), tone: 'success' });
  };

  const submitField = (e: FormEvent) => {
    e.preventDefault();
    const errors = validateNewDynamicField(draft);
    setDraftErrors(errors);
    if (errors.label || errors.options) {
      setFieldAttempt((n) => n + 1);
      return;
    }
    addField(buildDynamicField(draft, newId('dyn')));
    setDraft({ ...EMPTY_DRAFT, template: '' });
  };

  const removeField = (field: ReceiptDynamicField) => {
    const index = fields.findIndex((f) => f.id === field.id);
    setFields((list) => list.filter((f) => f.id !== field.id));
    toast.show({
      message: t('settings.receipts.fields.removed', { label: field.label }),
      tone: 'info',
      undo: () =>
        setFields((list) =>
          list.some((f) => f.id === field.id) ? list : [...list.slice(0, index), field, ...list.slice(index)],
        ),
    });
  };

  const submitLine = (e: FormEvent) => {
    e.preventDefault();
    const errors = validateCustomLine(line.label, line.value);
    setLineErrors(errors);
    if (errors.label || errors.value) {
      setLineAttempt((n) => n + 1);
      return;
    }
    setLines((l) => [...l, { id: newId('rl'), label: line.label.trim(), value: line.value.trim() }]);
    setLine({ label: '', value: '' });
  };

  const removeLine = (row: ReceiptCustomLine) => {
    const index = config.customLines.findIndex((l) => l.id === row.id);
    setLines((l) => l.filter((x) => x.id !== row.id));
    toast.show({
      message: t('settings.receipts.lines.removed', { label: row.label }),
      tone: 'info',
      undo: () =>
        setLines((l) => (l.some((x) => x.id === row.id) ? l : [...l.slice(0, index), row, ...l.slice(index)])),
    });
  };

  const err = (key?: MessageKey) => (key ? t(key) : undefined);

  return (
    <div className="flex flex-col gap-4">
      <div className={GROUP_CLASS}>
        <h3 id="receipt-suggested-title" className="text-base font-semibold">
          {t('settings.receipts.fields.suggested')}
        </h3>
        <p className="text-sm text-muted-foreground">{t('settings.receipts.fields.suggestedHint')}</p>
        <div role="group" aria-labelledby="receipt-suggested-title" className="flex flex-wrap gap-2">
          {SUGGESTED_DYNAMIC_FIELDS.map((sug) => (
            <button
              key={sug.label}
              type="button"
              className={CHIP_CLASS}
              onClick={() => addField({ ...sug, id: newId('dyn-sug') })}
            >
              <Icon icon={Plus} />
              {sug.label}
            </button>
          ))}
        </div>
      </div>

      <div className={GROUP_CLASS}>
        <h3 className="text-base font-semibold">{t('settings.receipts.fields.list', { count: fields.length })}</h3>
        {fields.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('settings.receipts.fields.empty')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border" data-testid="receipt-fields-list">
            {fields.map((f) => (
              <li key={f.id} className="flex flex-col gap-3 py-3" data-testid={`receipt-field-${f.id}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-primary"
                      checked={f.enabled}
                      onChange={(e) => patchField(f.id, { enabled: e.target.checked })}
                    />
                    <span>
                      {t('settings.receipts.fields.enabled')} «{f.label}»
                    </span>
                  </label>
                  <IconButton
                    icon={Trash2}
                    variant="ghost"
                    label={t('settings.receipts.fields.remove', { label: f.label })}
                    onClick={() => removeField(f)}
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <Field id={`input-field-label-${f.id}`} label={t('settings.receipts.fields.label')}>
                    {(c) => (
                      <input
                        {...c}
                        type="text"
                        autoComplete="off"
                        className={CONTROL_CLASS}
                        value={f.label}
                        onChange={(e) => patchField(f.id, { label: e.target.value })}
                      />
                    )}
                  </Field>
                  <Field id={`input-field-value-${f.id}`} label={t('settings.receipts.fields.value')}>
                    {(c) => (
                      <input
                        {...c}
                        type="text"
                        autoComplete="off"
                        className={`${CONTROL_CLASS} font-mono`}
                        value={f.valueTemplate}
                        onChange={(e) => patchField(f.id, { valueTemplate: e.target.value })}
                      />
                    )}
                  </Field>
                  <Field id={`select-field-position-${f.id}`} label={t('settings.receipts.fields.position')}>
                    {(c) => (
                      <select
                        {...c}
                        className={CONTROL_CLASS}
                        value={f.position}
                        onChange={(e) => patchField(f.id, { position: e.target.value as ReceiptDynamicFieldPosition })}
                      >
                        {POSITIONS.map((p) => (
                          <option key={p} value={p}>
                            {t(`settings.receipts.fields.positions.${p}` as MessageKey)}
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>
                  <Field id={`select-field-type-${f.id}`} label={t('settings.receipts.fields.type')}>
                    {(c) => (
                      <select
                        {...c}
                        className={CONTROL_CLASS}
                        value={f.fieldType}
                        onChange={(e) => patchField(f.id, { fieldType: e.target.value as ReceiptDynamicFieldType })}
                      >
                        {TYPES.map((ty) => (
                          <option key={ty} value={ty}>
                            {t(`settings.receipts.fields.types.${ty}` as MessageKey)}
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>
                  {f.fieldType === 'editable_select' && (
                    <div className="md:col-span-2">
                      <Field id={`input-field-options-${f.id}`} label={t('settings.receipts.fields.options')}>
                        {(c) => (
                          <input
                            {...c}
                            type="text"
                            autoComplete="off"
                            className={CONTROL_CLASS}
                            value={(f.options ?? []).join(', ')}
                            onChange={(e) => patchField(f.id, { options: parseOptions(e.target.value) })}
                          />
                        )}
                      </Field>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form
        ref={fieldFormRef}
        onSubmit={submitField}
        noValidate
        className={GROUP_CLASS}
        aria-labelledby="receipt-new-field-title"
        data-testid="receipt-new-field"
      >
        <h3 id="receipt-new-field-title" className="text-base font-semibold">
          {t('settings.receipts.fields.newTitle')}
        </h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Field
            id="input-new-field-label"
            label={t('settings.receipts.fields.label')}
            required
            error={err(draftErrors.label)}
          >
            {(c) => (
              <input
                {...c}
                type="text"
                autoComplete="off"
                className={CONTROL_CLASS}
                value={draft.label}
                onChange={(e) => {
                  setDraft((d) => ({ ...d, label: e.target.value }));
                  if (draftErrors.label) setDraftErrors({});
                }}
              />
            )}
          </Field>
          <Field
            id="input-new-field-value"
            label={t('settings.receipts.fields.value')}
            hint={t('settings.receipts.fields.valueHint')}
          >
            {(c) => (
              <input
                {...c}
                type="text"
                autoComplete="off"
                className={`${CONTROL_CLASS} font-mono`}
                value={draft.template}
                onChange={(e) => setDraft((d) => ({ ...d, template: e.target.value }))}
              />
            )}
          </Field>
          <Field id="select-new-field-type" label={t('settings.receipts.fields.type')}>
            {(c) => (
              <select
                {...c}
                className={CONTROL_CLASS}
                value={draft.type}
                onChange={(e) => setDraft((d) => ({ ...d, type: e.target.value as ReceiptDynamicFieldType }))}
              >
                {TYPES.map((ty) => (
                  <option key={ty} value={ty}>
                    {t(`settings.receipts.fields.types.${ty}` as MessageKey)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field id="select-new-field-position" label={t('settings.receipts.fields.position')}>
            {(c) => (
              <select
                {...c}
                className={CONTROL_CLASS}
                value={draft.position}
                onChange={(e) => setDraft((d) => ({ ...d, position: e.target.value as ReceiptDynamicFieldPosition }))}
              >
                {POSITIONS.map((p) => (
                  <option key={p} value={p}>
                    {t(`settings.receipts.fields.positions.${p}` as MessageKey)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {draft.type === 'editable_select' && (
            <div className="md:col-span-2">
              <Field
                id="input-new-field-options"
                label={t('settings.receipts.fields.options')}
                required
                error={err(draftErrors.options)}
              >
                {(c) => (
                  <input
                    {...c}
                    type="text"
                    autoComplete="off"
                    className={CONTROL_CLASS}
                    value={draft.optionsText}
                    onChange={(e) => {
                      setDraft((d) => ({ ...d, optionsText: e.target.value }));
                      if (draftErrors.options) setDraftErrors({});
                    }}
                  />
                )}
              </Field>
            </div>
          )}
        </div>
        <div>
          <Button id="btn-new-field-add" type="submit" variant="secondary" icon={Plus}>
            {t('settings.receipts.fields.add')}
          </Button>
        </div>
      </form>

      <div className={GROUP_CLASS} data-testid="receipt-lines">
        <div className="flex flex-col gap-1">
          <h3 id="receipt-lines-title" className="text-base font-semibold">
            {t('settings.receipts.lines.title')}
          </h3>
          <p className="text-sm text-muted-foreground">{t('settings.receipts.lines.hint')}</p>
        </div>
        <div className="flex flex-col gap-2">
          <span id="receipt-lines-suggested" className="text-sm text-muted-foreground">
            {t('settings.receipts.lines.suggested')}
          </span>
          <div role="group" aria-labelledby="receipt-lines-suggested" className="flex flex-wrap gap-2">
            {RECEIPT_CUSTOM_LINE_SUGGESTIONS.map((sug) => (
              <button
                key={sug.label}
                type="button"
                className={CHIP_CLASS}
                onClick={() => setLines((l) => [...l, { id: newId('cl'), label: sug.label, value: sug.value }])}
              >
                <Icon icon={Plus} />
                {sug.label}
              </button>
            ))}
          </div>
        </div>
        {config.customLines.length > 0 && (
          <ul className="flex flex-col gap-3">
            {config.customLines.map((row) => (
              <li key={row.id} className="flex flex-wrap items-end gap-2">
                <div className="min-w-0 flex-1 basis-40">
                  <Field id={`input-line-label-${row.id}`} label={t('settings.receipts.lines.label')}>
                    {(c) => (
                      <input
                        {...c}
                        type="text"
                        autoComplete="off"
                        className={CONTROL_CLASS}
                        value={row.label}
                        onChange={(e) =>
                          setLines((l) => l.map((x) => (x.id === row.id ? { ...x, label: e.target.value } : x)))
                        }
                      />
                    )}
                  </Field>
                </div>
                <div className="min-w-0 flex-1 basis-60">
                  <Field id={`input-line-value-${row.id}`} label={t('settings.receipts.lines.value')}>
                    {(c) => (
                      <input
                        {...c}
                        type="text"
                        autoComplete="off"
                        className={CONTROL_CLASS}
                        value={row.value}
                        onChange={(e) =>
                          setLines((l) => l.map((x) => (x.id === row.id ? { ...x, value: e.target.value } : x)))
                        }
                      />
                    )}
                  </Field>
                </div>
                <IconButton
                  icon={Trash2}
                  variant="ghost"
                  label={t('settings.receipts.lines.remove', { label: row.label })}
                  onClick={() => removeLine(row)}
                />
              </li>
            ))}
          </ul>
        )}
        <form
          ref={lineFormRef}
          onSubmit={submitLine}
          noValidate
          aria-labelledby="receipt-lines-title"
          className="grid grid-cols-1 gap-3 border-t border-border pt-3 md:grid-cols-2"
        >
          <Field id="input-new-line-label" label={t('settings.receipts.lines.newLabel')} error={err(lineErrors.label)}>
            {(c) => (
              <input
                {...c}
                type="text"
                autoComplete="off"
                className={CONTROL_CLASS}
                value={line.label}
                onChange={(e) => {
                  setLine((l) => ({ ...l, label: e.target.value }));
                  if (lineErrors.label) setLineErrors({});
                }}
              />
            )}
          </Field>
          <Field id="input-new-line-value" label={t('settings.receipts.lines.newValue')} error={err(lineErrors.value)}>
            {(c) => (
              <input
                {...c}
                type="text"
                autoComplete="off"
                className={CONTROL_CLASS}
                value={line.value}
                onChange={(e) => {
                  setLine((l) => ({ ...l, value: e.target.value }));
                  if (lineErrors.value) setLineErrors({});
                }}
              />
            )}
          </Field>
          <div className="md:col-span-2">
            <Button id="btn-new-line-add" type="submit" variant="secondary" icon={Plus}>
              {t('settings.receipts.lines.add')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
