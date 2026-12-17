'use client';
import { Check, Copy, Download, Printer, RefreshCw, ShieldAlert } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import { drawLogoBadge } from './lib/qr-logo';
import { referencesQrUrl } from './lib/references-qr';

export default function ReferencesQrCard({
  token,
  clientName,
  ar,
  admin = false,
  busy = false,
  onRevoke,
}: {
  token: string;
  clientName: string;
  ar: boolean;
  admin?: boolean;
  busy?: boolean;
  onRevoke?: (reason: string, regenerate: boolean) => Promise<void>;
}) {
  const t = (fr: string, da: string) => (ar ? da : fr);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [qrUrl, setQrUrl] = useState('');
  const [image, setImage] = useState('');
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [revokeReason, setRevokeReason] = useState('');
  const [revokeOpen, setRevokeOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!token || typeof window === 'undefined') return;
    void (async () => {
      try {
        const url = referencesQrUrl(window.location.origin, token);
        const canvas = document.createElement('canvas');
        await QRCode.toCanvas(canvas, url, {
          width: 768,
          margin: 4,
          errorCorrectionLevel: 'H',
          color: { dark: '#111111', light: '#ffffff' },
        });
        drawLogoBadge(canvas, null, true);
        if (cancelled) return;
        const target = canvasRef.current;
        if (target) {
          const ctx = target.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, target.width, target.height);
            ctx.drawImage(canvas, 0, 0, target.width, target.height);
          }
        }
        setQrUrl(url);
        setError(false);
        setImage(canvas.toDataURL('image/png'));
      } catch {
        if (!cancelled) {
          setError(true);
          setImage('');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function downloadPrintablePdf() {
    if (!qrUrl) return;
    setPdfBusy(true);
    try {
      const { PDFDocument } = await import('pdf-lib');
      const canvas = document.createElement('canvas');
      canvas.width = 1240;
      canvas.height = 1754;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas indisponible');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#111111';
      ctx.fillRect(0, 0, canvas.width, 220);
      ctx.fillStyle = '#ff9125';
      ctx.font = '700 58px Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SoraLink · Mes Références', canvas.width / 2, 115);
      ctx.fillStyle = '#ffffff';
      ctx.font = '500 32px Roboto, sans-serif';
      ctx.fillText(
        ar ? 'مرجع شخصي دائم للفواتير والعقود' : 'Accès personnel permanent aux références',
        canvas.width / 2,
        175,
      );

      ctx.fillStyle = '#111111';
      ctx.font = '700 48px Roboto, sans-serif';
      ctx.fillText(clientName.slice(0, 60), canvas.width / 2, 340);

      const qrCanvas = document.createElement('canvas');
      await QRCode.toCanvas(qrCanvas, qrUrl, {
        width: 820,
        margin: 4,
        errorCorrectionLevel: 'H',
        color: { dark: '#111111', light: '#ffffff' },
      });
      drawLogoBadge(qrCanvas, null, true);
      ctx.drawImage(qrCanvas, (canvas.width - 820) / 2, 430, 820, 820);

      ctx.fillStyle = '#5d6068';
      ctx.font = '400 30px Roboto, sans-serif';
      ctx.fillText(
        ar
          ? 'امسح رمز QR لعرض مراجع الفواتير والعقود الخاصة بك'
          : 'Scannez ce QR pour retrouver vos références de facturation',
        canvas.width / 2,
        1360,
      );
      ctx.fillStyle = '#b63b18';
      ctx.font = '700 28px Roboto, sans-serif';
      ctx.fillText('soralink.link', canvas.width / 2, 1620);

      const pdf = await PDFDocument.create();
      pdf.setTitle(`Mes Références - ${clientName}`);
      pdf.setAuthor('SoraLink');
      const png = await pdf.embedPng(canvas.toDataURL('image/png'));
      const page = pdf.addPage([419.5276, 595.2756]);
      page.drawImage(png, { x: 0, y: 0, width: 419.5276, height: 595.2756 });
      const bytes = await pdf.save();
      const blob = new Blob([bytes.slice().buffer], { type: 'application/pdf' });
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `mes-references-${token.slice(0, 8)}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div className="panel ref-qr-card">
      <div className="ref-qr-head">
        <span className="badge">{t('QR Privé · Mes Références', 'رمز QR خاص · مراجعي')}</span>
        <p className="hint">
          {t(
            'Ce QR contient uniquement un identifiant opaque permanent, sans aucune référence de facturation. Indépendant de la carte SoraLink publique.',
            'هاد الرمز كيحتاوي غير على معرّف خاص دائم، بلا حتى معلومة ديال الفواتير، ومفصول تماماً على البطاقة العمومية.',
          )}
        </p>
      </div>

      <div className="ref-qr-visual">
        <canvas
          ref={canvasRef}
          width={200}
          height={200}
          aria-label={t('QR personnel Mes Références', 'رمز QR الشخصي للمراجع')}
          style={{ display: error ? 'none' : 'block', width: 200, height: 200 }}
        />
        {!image && (
          <p className="hint" role="status">
            {error
              ? t('Impossible de générer le QR.', 'تعذّر إنشاء رمز QR.')
              : t('Préparation du QR…', 'كنوجدو رمز QR…')}
          </p>
        )}
      </div>

      <div className="ref-qr-actions">
        <a
          className="primary small"
          href={image || undefined}
          download={`mes-references-qr-${token.slice(0, 8)}.png`}
          aria-disabled={!image}
          onClick={(e) => {
            if (!image) e.preventDefault();
          }}
        >
          <Download size={16} />
          {t('Télécharger PNG', 'تحميل PNG')}
        </a>
        <button
          type="button"
          className="secondary small"
          disabled={!qrUrl || pdfBusy}
          onClick={downloadPrintablePdf}
        >
          <Printer size={16} />
          {pdfBusy ? t('Préparation…', 'كنوجدو…') : t('Fiche à imprimer (PDF)', 'ورقة للطباعة PDF')}
        </button>
        <button
          type="button"
          className="secondary small"
          disabled={!qrUrl}
          onClick={async () => {
            if (!qrUrl) return;
            try {
              await navigator.clipboard.writeText(qrUrl);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {}
          }}
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
          {copied ? t('Copié', 'تنسخ') : t('Copier le lien QR', 'نسخ رابط QR')}
        </button>
      </div>

      {admin && onRevoke && (
        <div className="ref-qr-admin">
          <button
            type="button"
            className="secondary small"
            disabled={busy}
            onClick={() => setRevokeOpen((v) => !v)}
          >
            <ShieldAlert size={15} />
            {t('Révoquer / Remplacer ce QR', 'إلغاء / تعويض هاد الرمز')}
          </button>
          {revokeOpen && (
            <div className="ref-qr-revoke-box">
              <label className="field">
                {t('Motif de révocation (facultatif)', 'سبب الإلغاء (اختياري)')}
                <input
                  value={revokeReason}
                  maxLength={240}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  placeholder={t('Ex: carte perdue, renouvellement…', 'مثلاً: ضياع البطاقة…')}
                />
              </label>
              <div className="row">
                <button
                  type="button"
                  className="primary small"
                  disabled={busy}
                  onClick={async () => {
                    await onRevoke(revokeReason, true);
                    setRevokeReason('');
                    setRevokeOpen(false);
                  }}
                >
                  <RefreshCw size={15} />
                  {t('Révoquer et générer un nouveau QR', 'إلغاء وإنشاء رمز جديد')}
                </button>
                <button
                  type="button"
                  className="secondary small"
                  disabled={busy}
                  onClick={async () => {
                    await onRevoke(revokeReason, false);
                    setRevokeReason('');
                    setRevokeOpen(false);
                  }}
                >
                  {t('Désactiver sans remplacer', 'تعطيل بلا تعويض')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
