// Finestra "Nuovo articolo" / "Modifica articolo" del catalogo gadget (pacchetto D-1, GAD-02 + modifica ed elimina).
import { useRef, useState, type FormEvent, type JSX } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { SidePanel } from '../ui/SidePanel';
import { t } from '../i18n';
import type { GadgetItem } from '../types';
import { useFocusFirstError } from '../events/formParts';
import {
  GADGET_CATEGORIES,
  emptyGadgetItemForm,
  gadgetItemFormFor,
  validateGadgetItemForm,
  type GadgetCategory,
  type GadgetItemFormErrors,
  type GadgetItemFormValues,
} from './gadgetItemForm';

export interface GadgetItemFormProps {
  item?: GadgetItem;
  onSubmit(item: Omit<GadgetItem, 'id'>): void;
  onDelete?(item: GadgetItem): void;
  onCancel(): void;
}

export function GadgetItemForm({ item, onSubmit, onDelete, onCancel }: GadgetItemFormProps): JSX.Element {
  const [v, setV] = useState<GadgetItemFormValues>(() => (item ? gadgetItemFormFor(item) : emptyGadgetItemForm()));
  const [errors, setErrors] = useState<GadgetItemFormErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  const [attempt, setAttempt] = useState(0);
  useFocusFirstError(formRef, attempt);
  const set = <K extends keyof GadgetItemFormValues>(key: K, value: GadgetItemFormValues[K]) => {
    setV((prev) => ({ ...prev, [key]: value }));
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const err = (key: keyof GadgetItemFormErrors) => (errors[key] ? t(errors[key]) : undefined);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const result = validateGadgetItemForm(v);
    setErrors(result.errors);
    if (!result.item) {
      setAttempt((n) => n + 1);
      return;
    }
    onSubmit(result.item);
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      <Field label={t('gadgets.item.name')} error={err('name')} required>
        {(c) => (
          <input
            {...c}
            id="input-gadget-name"
            type="text"
            className={CONTROL_CLASS}
            value={v.name}
            onChange={(e) => set('name', e.target.value)}
          />
        )}
      </Field>
      <Field label={t('gadgets.item.category')}>
        {(c) => (
          <select
            {...c}
            className={CONTROL_CLASS}
            value={v.category}
            onChange={(e) => set('category', e.target.value as GadgetCategory)}
          >
            {GADGET_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {t(`gadgets.item.categories.${cat}`)}
              </option>
            ))}
          </select>
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('gadgets.item.unitPrice')} error={err('unitPrice')} required>
          {(c) => (
            <input
              {...c}
              id="input-gadget-price"
              type="text"
              inputMode="decimal"
              className={CONTROL_CLASS}
              value={v.unitPrice}
              onChange={(e) => set('unitPrice', e.target.value)}
            />
          )}
        </Field>
        <Field label={t('gadgets.item.stockCount')} error={err('stockCount')} required>
          {(c) => (
            <input
              {...c}
              id="input-gadget-stock"
              type="text"
              inputMode="numeric"
              className={CONTROL_CLASS}
              value={v.stockCount}
              onChange={(e) => set('stockCount', e.target.value)}
            />
          )}
        </Field>
      </div>
      <Field label={t('gadgets.item.variants')} hint={t('gadgets.item.variantsHint')}>
        {(c) => (
          <input
            {...c}
            type="text"
            className={CONTROL_CLASS}
            value={v.variants}
            onChange={(e) => set('variants', e.target.value)}
          />
        )}
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {item && onDelete ? (
          <Button id="btn-gadget-delete" variant="ghost" icon={Trash2} onClick={() => onDelete(item)}>
            {t('gadgets.item.delete')}
          </Button>
        ) : (
          <span />
        )}
        <span className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={onCancel}>
            {t('common.actions.cancel')}
          </Button>
          <Button id="btn-gadget-save" type="submit">
            {t(item ? 'gadgets.item.submitEdit' : 'gadgets.item.submitNew')}
          </Button>
        </span>
      </div>
      {item && onDelete && <p className="text-sm text-muted-foreground">{t('gadgets.item.deleteHint')}</p>}
    </form>
  );
}

export interface GadgetItemPanelProps {
  /** 'new' = nuovo articolo; un articolo = modifica; null = chiusa. */
  target: GadgetItem | 'new' | null;
  onAdd(item: Omit<GadgetItem, 'id'>): void;
  onUpdate(item: GadgetItem): void;
  onDelete(item: GadgetItem): void;
  onClose(): void;
}

export function GadgetItemPanel({ target, onAdd, onUpdate, onDelete, onClose }: GadgetItemPanelProps): JSX.Element {
  const item = target && target !== 'new' ? target : undefined;
  return (
    <SidePanel
      open={target !== null}
      title={item ? t('gadgets.item.editTitle', { name: item.name }) : t('gadgets.item.newTitle')}
      onClose={onClose}
    >
      {target !== null && (
        <GadgetItemForm
          key={item?.id ?? 'new'}
          item={item}
          onSubmit={(values) => (item ? onUpdate({ ...values, id: item.id }) : onAdd(values))}
          onDelete={onDelete}
          onCancel={onClose}
        />
      )}
    </SidePanel>
  );
}
