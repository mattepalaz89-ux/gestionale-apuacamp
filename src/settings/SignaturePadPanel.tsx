// Pannello «Disegna la firma» (pacchetto D-6, RCF-09). Con il mouse o con il dito (prima solo il mouse).
import { useEffect, useRef, useState, type JSX, type PointerEvent } from 'react';
import { Check, Eraser } from 'lucide-react';
import { SidePanel } from '../ui/SidePanel';
import { Button } from '../ui/Button';
import { SIGNATURE_INK_COLOR } from '../utils/formAndReceiptTemplates';
import { t } from '../i18n';

const WIDTH = 420;
const HEIGHT = 130;

export interface SignaturePadPanelProps {
  open: boolean;
  onClose(): void;
  onUse(dataUrl: string): void;
}

export function SignaturePadPanel({ open, onClose, onUse }: SignaturePadPanelProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasInk, setHasInk] = useState(false);

  useEffect(() => {
    if (open) setHasInk(false);
  }, [open]);

  const point = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / (rect.width || canvas.width),
      y: ((e.clientY - rect.top) * canvas.height) / (rect.height || canvas.height),
    };
  };

  const start = (e: PointerEvent<HTMLCanvasElement>) => {
    const ctx = e.currentTarget.getContext('2d');
    if (!ctx) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drawingRef.current = true;
    ctx.strokeStyle = SIGNATURE_INK_COLOR;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const { x, y } = point(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = e.currentTarget.getContext('2d');
    if (!ctx) return;
    const { x, y } = point(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    if (!hasInk) setHasInk(true);
  };

  const stop = () => {
    drawingRef.current = false;
  };

  const clear = () => {
    const canvas = canvasRef.current;
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    setHasInk(false);
  };

  const use = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasInk) return;
    onUse(canvas.toDataURL('image/png'));
  };

  return (
    <SidePanel open={open} title={t('settings.receipts.stamp.padTitle')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p id="signature-pad-hint" className="text-sm text-muted-foreground">
          {t('settings.receipts.stamp.padHint')}
        </p>
        <canvas
          id="canvas-signature-pad"
          ref={canvasRef}
          width={WIDTH}
          height={HEIGHT}
          role="img"
          aria-label={t('settings.receipts.stamp.padCanvas')}
          aria-describedby="signature-pad-hint"
          className="w-full touch-none rounded-control border border-border-strong bg-surface"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={stop}
          onPointerCancel={stop}
          onPointerLeave={stop}
        />
        <div className="flex flex-wrap gap-2">
          <Button id="btn-signature-pad-clear" variant="secondary" icon={Eraser} onClick={clear}>
            {t('settings.receipts.stamp.padClear')}
          </Button>
          <Button id="btn-signature-pad-use" icon={Check} disabled={!hasInk} onClick={use}>
            {t('settings.receipts.stamp.padUse')}
          </Button>
        </div>
      </div>
    </SidePanel>
  );
}
