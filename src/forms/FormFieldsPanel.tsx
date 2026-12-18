// Domande dei Moduli Google (redesign D-8, SOC-08, SOC-27): ogni modifica si salva subito sui dati più recenti.
import { useEffect, useState, type FormEvent, type JSX } from 'react';
import { ArrowDown, ArrowUp, FileText, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { AssociationProfile, GoogleFormFieldConfig, GoogleFormQuestionType, GoogleFormTargetArea } from '../types';
import { SidePanel } from '../ui/SidePanel';
import { Button, IconButton } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { useToast } from '../ui/Toast';
import {
  DEFAULT_GOOGLE_FORM_FIELDS,
  SUGGESTED_EXTRA_FORM_FIELDS,
  resolveProfileFormFields,
} from '../utils/formAndReceiptTemplates';
import { newId } from '../utils/ids';
import { t, tPlural } from '../i18n';
import {
  activeCount,
  addSuggested,
  hasOptions,
  moveField,
  newCustomField,
  parseOptions,
  patchField,
  removeField,
  restoreField,
  visibleFields,
  type CustomFieldInput,
} from './formFields';

export interface GenerateFormParams {
  title: string;
  description: string;
  formType: GoogleFormTargetArea;
  fields: GoogleFormFieldConfig[];
}

export interface FormFieldsPanelProps {
  open: boolean;
  onClose: () => void;
  formType: GoogleFormTargetArea;
  title: string;
  description: string;
  profile: AssociationProfile;
  googleUserEmail: string | null;
  /** Applica la modifica al profilo più recente (due persone sullo stesso account). */
  onChangeProfile: (label: string, update: (profile: AssociationProfile) => AssociationProfile) => void;
  onGenerate?: (params: GenerateFormParams) => Promise<void>;
  generating?: boolean;
}

const TYPES: GoogleFormTargetArea[] = ['tesseramento', 'evento', 'gadget'];
const QUESTION_TYPES: GoogleFormQuestionType[] = ['short_text', 'paragraph', 'radio', 'checkbox'];
const EMPTY_INPUT: CustomFieldInput = {
  title: '',
  description: '',
  type: 'paragraph',
  options: '',
  required: false,
  standard: true,
};

/** Campo di testo che salva quando perde il focus (o con Invio), non a ogni tasto. */
function CommitInput({
  label,
  value,
  onCommit,
  placeholder,
}: {
  label: string;
  value: string;
  onCommit: (v: string) => void;
  placeholder?: string;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const commit = () => {
    if (text !== value) onCommit(text);
  };
  return (
    <Field label={label}>
      {(control) => (
        <input
          {...control}
          value={text}
          placeholder={placeholder}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
          }}
          className={CONTROL_CLASS}
        />
      )}
    </Field>
  );
}

export function FormFieldsPanel(props: FormFieldsPanelProps): JSX.Element {
  const { open, onClose, profile, googleUserEmail, onChangeProfile, onGenerate, generating = false } = props;
  const toast = useToast();
  const [formType, setFormType] = useState(props.formType);
  const [title, setTitle] = useState(props.title);
  const [description, setDescription] = useState(props.description);
  const [input, setInput] = useState<CustomFieldInput>(EMPTY_INPUT);
  const [titleError, setTitleError] = useState(false);

  useEffect(() => {
    if (open) {
      setFormType(props.formType);
      setTitle(props.title);
      setDescription(props.description);
      setInput(EMPTY_INPUT);
      setTitleError(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const fields = resolveProfileFormFields(profile);
  const shown = visibleFields(fields, formType);
  const count = activeCount(fields, formType);

  /**
   * Applica `op` all'elenco più recente; con `message` mostra il messaggio con «Annulla».
   * `undoOp` dice come tornare indietro sull'elenco più recente (di solito: l'elenco di prima).
   */
  const change = (
    op: (list: GoogleFormFieldConfig[]) => GoogleFormFieldConfig[],
    message?: string,
    undoOp?: (latest: GoogleFormFieldConfig[], before: GoogleFormFieldConfig[]) => GoogleFormFieldConfig[],
  ) => {
    const before = fields;
    onChangeProfile(t('formFields.changed'), (p) => ({ ...p, formStandardFields: op(resolveProfileFormFields(p)) }));
    if (message) {
      toast.show({
        message,
        tone: 'success',
        undo: () =>
          onChangeProfile(t('formFields.changed'), (p) => ({
            ...p,
            formStandardFields: undoOp ? undoOp(resolveProfileFormFields(p), before) : before,
          })),
      });
    }
  };

  const addCustom = (e: FormEvent) => {
    e.preventDefault();
    if (!input.title.trim()) {
      setTitleError(true);
      return;
    }
    const created = newCustomField(input, formType, newId('custom-f'));
    change((list) => [...list, created], t('formFields.added', { name: created.title }));
    setInput(EMPTY_INPUT);
    setTitleError(false);
  };

  const addSuggestion = (tpl: Omit<GoogleFormFieldConfig, 'id'>) => {
    if (!addSuggested(fields, tpl, 'check').added) {
      toast.show({ message: t('formFields.suggestedPresent', { name: tpl.title }), tone: 'info' });
      return;
    }
    const id = newId('sug-f');
    change((list) => addSuggested(list, tpl, id).fields, t('formFields.suggestedAdded', { name: tpl.title }));
  };

  const generate = () => {
    if (!onGenerate) return;
    void onGenerate({
      title: title.trim() || t('formFields.defaultTitle'),
      description: description.trim(),
      formType,
      fields: shown.filter((f) => f.enabledByDefault !== false),
    });
  };

  const suggestions = SUGGESTED_EXTRA_FORM_FIELDS.filter((tpl) => addSuggested(fields, tpl, 'check').added);

  const footer = (
    <>
      <Button
        variant="ghost"
        icon={RotateCcw}
        onClick={() => change(() => DEFAULT_GOOGLE_FORM_FIELDS, t('formFields.resetDone'))}
      >
        {t('formFields.reset')}
      </Button>
      {onGenerate && (
        <Button className="ml-auto" icon={FileText} loading={generating} disabled={!googleUserEmail} onClick={generate}>
          {googleUserEmail ? tPlural('formFields.generate', count) : t('formFields.needLogin')}
        </Button>
      )}
    </>
  );

  return (
    <SidePanel open={open} size="wide" title={t('formFields.title')} onClose={onClose} footer={footer}>
      <div className="flex flex-col gap-6">
        <p className="text-base text-muted-foreground">
          {t('formFields.intro')} {t('formFields.savedHint')}
        </p>

        <section className="flex flex-col gap-3">
          <h3 className="text-base font-semibold">{t('formFields.formSection')}</h3>
          <Field label={t('formFields.formType')}>
            {(control) => (
              <select
                {...control}
                value={formType}
                onChange={(e) => setFormType(e.target.value as GoogleFormTargetArea)}
                className={CONTROL_CLASS}
              >
                {TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(`formFields.types.${type}`)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t('formFields.formTitle')}>
              {(control) => (
                <input
                  {...control}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={CONTROL_CLASS}
                />
              )}
            </Field>
            <Field label={t('formFields.formDescription')}>
              {(control) => (
                <input
                  {...control}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className={CONTROL_CLASS}
                />
              )}
            </Field>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h3 className="text-base font-semibold">{t('formFields.questionsSection', { count })}</h3>
          <ul className="flex flex-col gap-3" data-testid="form-questions">
            {shown.map((f, i) => (
              <li key={f.id} className="flex flex-col gap-3 rounded-card border border-border p-3">
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-4 size-4 shrink-0 accent-primary"
                    aria-label={t('formFields.include', { name: f.title })}
                    checked={f.enabledByDefault !== false}
                    onChange={(e) => change((list) => patchField(list, f.id, { enabledByDefault: e.target.checked }))}
                  />
                  <div className="min-w-0 flex-1">
                    <CommitInput
                      label={t('formFields.questionTitle')}
                      value={f.title}
                      onCommit={(v) => v.trim() && change((list) => patchField(list, f.id, { title: v.trim() }))}
                    />
                  </div>
                  <div className="flex shrink-0 gap-1 pt-6">
                    <IconButton
                      icon={ArrowUp}
                      label={t('formFields.moveUp', { name: f.title })}
                      disabled={i === 0}
                      onClick={() => change((list) => moveField(list, f.id, 'up'))}
                    />
                    <IconButton
                      icon={ArrowDown}
                      label={t('formFields.moveDown', { name: f.title })}
                      disabled={i === shown.length - 1}
                      onClick={() => change((list) => moveField(list, f.id, 'down'))}
                    />
                    <IconButton
                      icon={Trash2}
                      label={t('formFields.remove', { name: f.title })}
                      onClick={() =>
                        change(
                          (list) => removeField(list, f.id),
                          t('formFields.removed', { name: f.title }),
                          // «Annulla» rimette solo questa domanda: le modifiche fatte altrove restano.
                          (latest, before) => restoreField(latest, before, f.id),
                        )
                      }
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <CommitInput
                    label={t('formFields.questionDescription')}
                    value={f.description ?? ''}
                    onCommit={(v) => change((list) => patchField(list, f.id, { description: v.trim() || undefined }))}
                  />
                  <Field label={t('formFields.questionType')}>
                    {(control) => (
                      <select
                        {...control}
                        value={f.questionType}
                        onChange={(e) =>
                          change((list) =>
                            patchField(list, f.id, { questionType: e.target.value as GoogleFormQuestionType }),
                          )
                        }
                        className={CONTROL_CLASS}
                      >
                        {QUESTION_TYPES.map((q) => (
                          <option key={q} value={q}>
                            {t(`formFields.questionTypes.${q}`)}
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>
                  {hasOptions(f.questionType) && (
                    <CommitInput
                      label={t('formFields.options')}
                      value={(f.options ?? []).join(', ')}
                      onCommit={(v) =>
                        change((list) =>
                          patchField(list, f.id, {
                            options: parseOptions(v),
                          }),
                        )
                      }
                    />
                  )}
                </div>
                <div className="flex flex-wrap gap-4">
                  <label className="inline-flex min-h-11 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={f.required}
                      onChange={(e) => change((list) => patchField(list, f.id, { required: e.target.checked }))}
                    />
                    {t('formFields.required')}
                  </label>
                  <label className="inline-flex min-h-11 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={f.isStandardForAllForms}
                      onChange={(e) =>
                        change((list) => patchField(list, f.id, { isStandardForAllForms: e.target.checked }))
                      }
                    />
                    {t('formFields.standard')}
                  </label>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {suggestions.length > 0 && (
          <section className="flex flex-col gap-3">
            <h3 className="text-base font-semibold">{t('formFields.suggestedSection')}</h3>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((tpl) => (
                <Button key={tpl.title} variant="secondary" size="sm" icon={Plus} onClick={() => addSuggestion(tpl)}>
                  {tpl.title}
                </Button>
              ))}
            </div>
          </section>
        )}

        <form
          onSubmit={addCustom}
          className="flex flex-col gap-3 rounded-card border border-border bg-surface-muted p-4"
          noValidate
        >
          <h3 className="text-base font-semibold">{t('formFields.addSection')}</h3>
          <Field label={t('formFields.questionTitle')} error={titleError ? t('formFields.titleError') : undefined}>
            {(control) => (
              <input
                {...control}
                value={input.title}
                placeholder={t('formFields.addTitlePlaceholder')}
                onChange={(e) => setInput({ ...input, title: e.target.value })}
                className={CONTROL_CLASS}
              />
            )}
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t('formFields.questionDescription')}>
              {(control) => (
                <input
                  {...control}
                  value={input.description}
                  placeholder={t('formFields.addDescriptionPlaceholder')}
                  onChange={(e) => setInput({ ...input, description: e.target.value })}
                  className={CONTROL_CLASS}
                />
              )}
            </Field>
            <Field label={t('formFields.questionType')}>
              {(control) => (
                <select
                  {...control}
                  value={input.type}
                  onChange={(e) => setInput({ ...input, type: e.target.value as GoogleFormQuestionType })}
                  className={CONTROL_CLASS}
                >
                  {QUESTION_TYPES.map((q) => (
                    <option key={q} value={q}>
                      {t(`formFields.questionTypes.${q}`)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            {hasOptions(input.type) && (
              <Field label={t('formFields.options')}>
                {(control) => (
                  <input
                    {...control}
                    value={input.options}
                    placeholder={t('formFields.addOptionsPlaceholder')}
                    onChange={(e) => setInput({ ...input, options: e.target.value })}
                    className={CONTROL_CLASS}
                  />
                )}
              </Field>
            )}
          </div>
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={input.standard}
                onChange={(e) => setInput({ ...input, standard: e.target.checked })}
              />
              {t('formFields.standard')}
            </label>
            <label className="inline-flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={input.required}
                onChange={(e) => setInput({ ...input, required: e.target.checked })}
              />
              {t('formFields.required')}
            </label>
          </div>
          <div>
            <Button type="submit" variant="secondary" icon={Plus}>
              {t('formFields.add')}
            </Button>
          </div>
        </form>
      </div>
    </SidePanel>
  );
}
