'use client';
import type { DashboardContext } from './dashboard-editor';
import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { responseErrorMessage, thrownMessage } from './lib/response-error';
import { fieldKeyFor, MAX_ENTRIES, type ReferenceSettings } from './lib/references/model';
import './references.css';

type Value = string | number | boolean | null;
type Entry = {
  id: string;
  category: string;
  supplier: string;
  reference: string;
  label: string;
  data: Record<string, Value>;
};
type Form = Omit<Entry, 'id' | 'data'> & { data: Record<string, string> };
type ListKind = 'categories' | 'suppliers';

const emptyForm: Form = { category: '', supplier: '', reference: '', label: '', data: {} };
const hasValue = (v: unknown) => v !== undefined && v !== null && v !== '';

export default function DashboardReferences({
  context,
}: {
  context: Pick<DashboardContext, 't' | 'ar' | 'setMsg'>;
}) {
  const { t, ar, setMsg } = context;
  const [settings, setSettings] = useState<ReferenceSettings>({
    categories: [],
    suppliers: [],
    fields: [],
  });
  const [entries, setEntries] = useState<Entry[]>([]);
  const [token, setToken] = useState('');
  const [qr, setQr] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'auth' | 'error'>('loading');
  const [working, setWorking] = useState(false);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<Record<ListKind | 'fields', string>>({
    categories: '',
    suppliers: '',
    fields: '',
  });
  const [editing, setEditing] = useState<Entry | 'new' | null>(null);
  const [form, setForm] = useState<Form>(emptyForm);

  const failure = (fr: string, da: string) => ({ fr, ar: da });
  const fail = (error: unknown, fallback: { fr: string; ar: string }) =>
    setMsg(thrownMessage(error, ar, fallback));

  async function post(body: unknown): Promise<any> {
    const response = await fetch('/api/references', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!response.ok)
      throw new Error(
        await responseErrorMessage(
          response,
          ar,
          failure('Enregistrement impossible.', 'ما قدرناش نسجلو.'),
        ),
      );
    return response.json();
  }

  function applyLoaded(body: any) {
    setSettings(body.settings);
    setEntries(body.entries);
    setToken(body.token);
    setStatus('ready');
  }

  async function load() {
    try {
      const response = await fetch('/api/references');
      if (response.status === 401) return setStatus('auth');
      if (!response.ok) throw new Error('load');
      applyLoaded(await response.json());
    } catch {
      setStatus('error');
    }
  }

  useEffect(() => {
    fetch('/api/references')
      .then((response) => {
        if (response.status === 401) return setStatus('auth');
        if (!response.ok) throw new Error('load');
        return response.json().then(applyLoaded);
      })
      .catch(() => setStatus('error'));
  }, []);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    QRCode.toDataURL(`${window.location.origin}/references/${token}`, { margin: 1, width: 240 })
      .then((url) => !cancelled && setQr(url))
      .catch(() => !cancelled && setQr(''));
    return () => {
      cancelled = true;
    };
  }, [token]);

  const fallbackSave = failure('Enregistrement impossible.', 'ما قدرناش نسجلو.');

  async function saveLists(next: ReferenceSettings) {
    setWorking(true);
    try {
      const body = await post({ action: 'saveSettings', settings: next });
      setSettings(body.settings);
    } catch (error) {
      fail(error, fallbackSave);
    } finally {
      setWorking(false);
    }
  }

  function addName(kind: ListKind) {
    const value = draft[kind].trim();
    if (!value) return;
    if (settings[kind].some((v) => v.toLowerCase() === value.toLowerCase()))
      return setMsg(t('Ce nom existe déjà.', 'الاسم هذا كاين أصلا.'));
    setDraft({ ...draft, [kind]: '' });
    void saveLists({ ...settings, [kind]: [...settings[kind], value] });
  }

  function removeName(kind: ListKind, value: string) {
    const used = entries.filter(
      (e) => e[kind === 'categories' ? 'category' : 'supplier'] === value,
    ).length;
    if (used)
      return setMsg(
        t(
          `Utilisé par ${used} référence(s) : modifiez-les avant de le retirer.`,
          `مستعمل فـ ${used} مرجع : بدّلهم قبل ما تحيدو.`,
        ),
      );
    void saveLists({ ...settings, [kind]: settings[kind].filter((v) => v !== value) });
  }

  function addField() {
    const label = draft.fields.trim();
    if (!label) return;
    const key = fieldKeyFor(
      label,
      settings.fields.map((f) => f.key),
    );
    setDraft({ ...draft, fields: '' });
    void saveLists({ ...settings, fields: [...settings.fields, { key, label }] });
  }

  function removeField(key: string, label: string) {
    const used = entries.filter((e) => hasValue(e.data[key])).length;
    if (used)
      return setMsg(
        t(
          `Le champ « ${label} » a une valeur dans ${used} référence(s).`,
          `الحقل « ${label} » فيه قيمة فـ ${used} مرجع.`,
        ),
      );
    void saveLists({ ...settings, fields: settings.fields.filter((f) => f.key !== key) });
  }

  function openForm(entry?: Entry) {
    setEditing(entry ?? 'new');
    setForm({
      category: entry?.category ?? '',
      supplier: entry?.supplier ?? '',
      reference: entry?.reference ?? '',
      label: entry?.label ?? '',
      data: Object.fromEntries(
        settings.fields.map((f) => [
          f.key,
          hasValue(entry?.data[f.key]) ? String(entry?.data[f.key]) : '',
        ]),
      ),
    });
  }

  function closeForm() {
    setEditing(null);
    setForm(emptyForm);
  }

  async function saveEntry(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    // Les valeurs de champs inconnus des réglages actuels sont conservées.
    const data: Record<string, Value> = editing === 'new' ? {} : { ...editing.data };
    for (const f of settings.fields) {
      const value = (form.data[f.key] ?? '').trim();
      if (value) data[f.key] = value;
      else delete data[f.key];
    }
    const entry = {
      category: form.category.trim(),
      supplier: form.supplier.trim(),
      reference: form.reference.trim(),
      label: form.label.trim(),
      data,
    };
    setWorking(true);
    try {
      if (editing === 'new') await post({ action: 'createEntry', entry });
      else await post({ action: 'updateEntry', id: editing.id, entry });
      closeForm();
      setMsg(t('Référence enregistrée.', 'المرجع تسجل.'));
      await load();
    } catch (error) {
      fail(error, fallbackSave);
    } finally {
      setWorking(false);
    }
  }

  async function deleteEntry(entry: Entry) {
    if (!window.confirm(t('Supprimer cette référence ?', 'تمسح هاد المرجع؟'))) return;
    setWorking(true);
    try {
      await post({ action: 'deleteEntry', id: entry.id });
      if (editing !== 'new' && editing?.id === entry.id) closeForm();
      await load();
    } catch (error) {
      fail(error, failure('Suppression impossible.', 'ما قدرناش نمسحو.'));
    } finally {
      setWorking(false);
    }
  }

  async function importFile(file: File) {
    setWorking(true);
    try {
      const document = JSON.parse(await file.text());
      const body = await post({ action: 'import', document });
      setMsg(t(`${body.imported} référence(s) importée(s).`, `تزادو ${body.imported} مرجع.`));
      await load();
    } catch (error) {
      if (error instanceof SyntaxError)
        setMsg(t('Fichier JSON invalide.', 'الملف ماشي JSON صحيح.'));
      else fail(error, failure('Import impossible.', 'ما قدرناش ندخلو الملف.'));
    } finally {
      setWorking(false);
    }
  }

  const search = query.trim().toLowerCase();
  const shown = entries.filter(
    (e) =>
      !search ||
      [e.category, e.supplier, e.reference, e.label, ...Object.values(e.data).map(String)]
        .join(' ')
        .toLowerCase()
        .includes(search),
  );
  const link = token ? `${window.location.origin}/references/${token}` : '';

  if (status === 'loading')
    return (
      <section className="panel">
        <p className="hint">{t('Chargement…', 'كنتحمّل…')}</p>
      </section>
    );
  if (status === 'auth')
    return (
      <section className="panel">
        <h2>{t('Mes références', 'المراجع ديالي')}</h2>
        <p className="hint">
          {t('Connectez-vous pour gérer vos références.', 'دخل للحساب باش تسير المراجع ديالك.')}
        </p>
      </section>
    );
  if (status === 'error')
    return (
      <section className="panel">
        <h2>{t('Mes références', 'المراجع ديالي')}</h2>
        <p className="hint">{t('Service temporairement indisponible.', 'الخدمة ما كاينة دابا.')}</p>
        <button className="secondary small" onClick={() => void load()}>
          {t('Réessayer', 'عاود جرّب')}
        </button>
      </section>
    );

  const listEditor = (kind: ListKind, fr: string, da: string) => (
    <div className="reference-list">
      <h3>{t(fr, da)}</h3>
      <div className="reference-chips">
        {settings[kind].length === 0 && (
          <p className="hint">{t('Aucun pour le moment.', 'ما كاين حتى واحد دابا.')}</p>
        )}
        {settings[kind].map((value) => (
          <span key={value} className="reference-chip">
            {value}
            <button
              type="button"
              aria-label={t(`Retirer ${value}`, `حيد ${value}`)}
              disabled={working}
              onClick={() => removeName(kind, value)}
            >
              <X size={14} />
            </button>
          </span>
        ))}
      </div>
      <form
        className="reference-add"
        onSubmit={(e) => {
          e.preventDefault();
          addName(kind);
        }}
      >
        <input
          value={draft[kind]}
          maxLength={120}
          aria-label={t(fr, da)}
          onChange={(e) => setDraft({ ...draft, [kind]: e.target.value })}
        />
        <button className="secondary small" disabled={working || !draft[kind].trim()}>
          <Plus size={16} />
          {t('Ajouter', 'زيد')}
        </button>
      </form>
    </div>
  );

  return (
    <section className="panel references">
      <h2>{t('Mes références', 'المراجع ديالي')}</h2>
      <p className="hint">
        {t(
          'Saisie manuelle de vos références, avec catégories, fournisseurs et champs personnalisés.',
          'كتسجل المراجع بيدك، مع الفئات والمورّدين والحقول اللي بغيتي.',
        )}
      </p>

      <div className="reference-lists">
        {listEditor('categories', 'Catégories', 'الفئات')}
        {listEditor('suppliers', 'Fournisseurs', 'المورّدين')}
        <div className="reference-list">
          <h3>{t('Champs', 'الحقول')}</h3>
          <div className="reference-chips">
            {settings.fields.length === 0 && (
              <p className="hint">{t('Aucun champ pour le moment.', 'ما كاين حتى حقل دابا.')}</p>
            )}
            {settings.fields.map((field) => (
              <span key={field.key} className="reference-chip">
                {field.label}
                <button
                  type="button"
                  aria-label={t(`Retirer ${field.label}`, `حيد ${field.label}`)}
                  disabled={working}
                  onClick={() => removeField(field.key, field.label)}
                >
                  <X size={14} />
                </button>
              </span>
            ))}
          </div>
          <form
            className="reference-add"
            onSubmit={(e) => {
              e.preventDefault();
              addField();
            }}
          >
            <input
              value={draft.fields}
              maxLength={120}
              aria-label={t('Nom du champ', 'اسم الحقل')}
              onChange={(e) => setDraft({ ...draft, fields: e.target.value })}
            />
            <button className="secondary small" disabled={working || !draft.fields.trim()}>
              <Plus size={16} />
              {t('Ajouter', 'زيد')}
            </button>
          </form>
        </div>
      </div>

      <div className="reference-toolbar">
        <input
          type="search"
          value={query}
          placeholder={t('Rechercher', 'قلّب')}
          aria-label={t('Rechercher', 'قلّب')}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button className="primary small" disabled={working} onClick={() => openForm()}>
          <Plus size={16} />
          {t('Ajouter une référence', 'زيد مرجع')}
        </button>
        <label className="secondary small">
          <Upload size={16} />
          {t('Importer JSON', 'دخّل JSON')}
          <input
            type="file"
            accept="application/json,.json"
            hidden
            disabled={working}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void importFile(file);
            }}
          />
        </label>
        <a className="secondary small" href="/api/references?export=1" download>
          <Download size={16} />
          {t('Exporter JSON', 'صدّر JSON')}
        </a>
        <span className="hint">
          {entries.length} / {MAX_ENTRIES}
        </span>
      </div>

      {editing && (
        <form className="reference-form" onSubmit={saveEntry}>
          <h3>
            {editing === 'new'
              ? t('Nouvelle référence', 'مرجع جديد')
              : t('Modifier la référence', 'بدّل المرجع')}
          </h3>
          <div className="reference-grid">
            <label className="field">
              {t('Référence', 'المرجع')}
              <input
                value={form.reference}
                maxLength={120}
                onChange={(e) => setForm({ ...form, reference: e.target.value })}
              />
            </label>
            <label className="field">
              {t('Libellé', 'الاسم')}
              <input
                value={form.label}
                maxLength={200}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
              />
            </label>
            <label className="field">
              {t('Catégorie', 'الفئة')}
              <input
                list="reference-categories"
                value={form.category}
                maxLength={120}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              />
            </label>
            <label className="field">
              {t('Fournisseur', 'المورّد')}
              <input
                list="reference-suppliers"
                value={form.supplier}
                maxLength={120}
                onChange={(e) => setForm({ ...form, supplier: e.target.value })}
              />
            </label>
            {settings.fields.map((f) => (
              <label key={f.key} className="field">
                {f.label}
                <input
                  value={form.data[f.key] ?? ''}
                  maxLength={1000}
                  onChange={(e) =>
                    setForm({ ...form, data: { ...form.data, [f.key]: e.target.value } })
                  }
                />
              </label>
            ))}
          </div>
          <datalist id="reference-categories">
            {settings.categories.map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
          <datalist id="reference-suppliers">
            {settings.suppliers.map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
          <div className="reference-actions">
            <button className="primary small" disabled={working}>
              {t('Enregistrer', 'سجّل')}
            </button>
            <button type="button" className="secondary small" onClick={closeForm}>
              {t('Annuler', 'سالي')}
            </button>
          </div>
        </form>
      )}

      {shown.length === 0 ? (
        <p className="hint">
          {entries.length === 0
            ? t('Aucune référence pour le moment.', 'ما كاين حتى مرجع دابا.')
            : t('Aucun résultat.', 'ما كاين حتى نتيجة.')}
        </p>
      ) : (
        <div className="reference-table-wrap">
          <table className="reference-table">
            <thead>
              <tr>
                <th>{t('Référence', 'المرجع')}</th>
                <th>{t('Libellé', 'الاسم')}</th>
                <th>{t('Catégorie', 'الفئة')}</th>
                <th>{t('Fournisseur', 'المورّد')}</th>
                <th>
                  <span className="visually-hidden">{t('Actions', 'الإجراءات')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((entry) => (
                <tr key={entry.id}>
                  <td>{entry.reference}</td>
                  <td>{entry.label}</td>
                  <td>{entry.category}</td>
                  <td>{entry.supplier}</td>
                  <td className="reference-row-actions">
                    <button
                      className="secondary small"
                      aria-label={t('Modifier', 'بدّل')}
                      disabled={working}
                      onClick={() => openForm(entry)}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      className="secondary small"
                      aria-label={t('Supprimer', 'امسح')}
                      disabled={working}
                      onClick={() => void deleteEntry(entry)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="reference-share">
        <h3>{t('Lien privé et QR code', 'رابط خاص و QR code')}</h3>
        <p className="hint">
          {t(
            'Ce lien est permanent et réservé à la lecture de vos références. Ne le partagez qu’avec les personnes concernées.',
            'هاد الرابط دائم وكيقرا غير المراجع ديالك. صيفطو غير للناس اللي معنيين.',
          )}
        </p>
        {link && (
          <>
            <input
              className="reference-link"
              readOnly
              value={link}
              onFocus={(e) => e.target.select()}
            />
            <div className="reference-actions">
              <button
                className="secondary small"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link);
                    setMsg(t('Lien copié.', 'الرابط تنسخ.'));
                  } catch {
                    setMsg(t('Copie impossible.', 'ما قدرناش ننسخو.'));
                  }
                }}
              >
                {t('Copier le lien', 'نسخ الرابط')}
              </button>
            </div>
          </>
        )}
        {qr && (
          // eslint-disable-next-line @next/next/no-img-element -- data URL du QR, pas de next/image
          <img
            className="reference-qr"
            src={qr}
            alt={t('QR code vers vos références', 'QR code لمراجعك')}
            width={240}
            height={240}
          />
        )}
      </div>
    </section>
  );
}
