// Impostazioni › Azzera gestionale (redesign 2b-13a, IMP-20). Il testo dice cosa succede davvero: si cancella
// tutto, anche i dati dell'associazione, dopo una copia automatica. È l'unica azione che chiede conferma.
import { useState, type JSX } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { t } from '../i18n';

export interface ResetSectionProps {
  /** Salva la copia e poi azzera (App: runWithGuaranteedPreActionBackup). */
  onReset(): void;
}

export function ResetSection({ onReset }: ResetSectionProps): JSX.Element {
  const [confirming, setConfirming] = useState(false);
  return (
    <section
      className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4"
      aria-labelledby="reset-title"
      data-testid="reset-section"
    >
      <h2 id="reset-title" className="text-lg font-semibold">
        {t('settings.reset.title')}
      </h2>
      <p className="text-base">{t('settings.reset.intro')}</p>
      <p className="text-sm text-muted-foreground">{t('settings.reset.what')}</p>
      <p className="text-sm text-muted-foreground">{t('settings.reset.backup')}</p>
      <p className="text-sm text-muted-foreground">{t('settings.reset.restore')}</p>
      <div>
        <Button id="btn-reset-open" variant="danger" icon={RotateCcw} onClick={() => setConfirming(true)}>
          {t('settings.reset.button')}
        </Button>
      </div>
      <ConfirmDialog
        open={confirming}
        title={t('settings.reset.confirmTitle')}
        description={t('settings.reset.confirmText')}
        confirmLabel={t('settings.reset.confirm')}
        tone="danger"
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          onReset();
        }}
      />
    </section>
  );
}
