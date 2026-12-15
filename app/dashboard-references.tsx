'use client';
import type { DashboardContext } from './dashboard-editor';
import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Download, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { responseErrorMessage, thrownMessage } from './lib/response-error';
import {
  FIELD_TYPES,
  fieldKeyFor,
  MAX_ENTRIES,
  MAX_TEMPLATES,
  type ReferenceField,
  type ReferenceSettings,
  type ReferenceSupplier,
  type ReferenceTemplate,
} from './lib/references/model';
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
type FieldType = (typeof FIELD_TYPES)[number];
type TemplateMode = 'none' | 'optional' | 'required';
type TemplateDraft = {
  name: string;
  category: string;
  supplier: string;
  fields: Record<string, TemplateMode>;
};
type ImportPreview = { document: any; total: number; toReview: number };

const emptyForm: Form = { category: '', supplier: '', reference: '', label: '', data: {} };
const emptyTemplate: TemplateDraft = { name: '', category: '', supplier: '', fields: {} };
const hasValue = (v: unknown) => v !== undefined && v !== null && v !== '';

// Filtre de la bibliothèque : catégorie, fournisseur et recherche libre, sans casse ni accents.
export const normalizeSearch = (v: string) =>
  v
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

// Modèle qui n'apporte que des champs : une référence libre, puis tous les champs du compte.
export const FIELDS_ONLY_TEMPLATE: ReferenceTemplate = {
  id: 'custom_fields',
  name: 'custom-fields',
  category: '',
  supplier: '',
  fields: [],
};

export function filterTemplates(
  templates: ReferenceTemplate[],
  fields: ReferenceField[],
  filter: { category?: string; supplier?: string; query?: string },
) {
  const category = normalizeSearch(filter.category ?? '');
  const supplier = normalizeSearch(filter.supplier ?? '');
  const query = normalizeSearch(filter.query ?? '');
  const labelOf = (key: string) => fields.find((f) => f.key === key)?.label ?? key;
  return templates.filter((t) => {
    // La référence libre reste toujours proposée : les modèles ne limitent pas la saisie.
    if (t.id !== FIELDS_ONLY_TEMPLATE.id) {
      if (category && normalizeSearch(t.category) !== category) return false;
      if (supplier && normalizeSearch(t.supplier) !== supplier) return false;
    } else if (supplier) return false;
    if (!query) return true;
    return normalizeSearch(
      [t.name, t.category, t.supplier, ...t.fields.map((f) => labelOf(f.key))].join(' '),
    ).includes(query);
  });
}

// Fournisseurs locaux actifs sans modèle : proposés pour la catégorie choisie, sans champ imposé.
export function supplierTemplates(
  suppliers: ReferenceSupplier[],
  templates: ReferenceTemplate[],
  category = '',
): ReferenceTemplate[] {
  return suppliers
    .filter(
      (s) =>
        s.active && !templates.some((t) => normalizeSearch(t.supplier) === normalizeSearch(s.name)),
    )
    .map((s) => ({
      id: `fournisseur:${s.name}`,
      name: s.name,
      category,
      supplier: s.name,
      fields: [],
    }));
}

export default function DashboardReferences({
  context,
}: {
  context: Pick<DashboardContext, 't' | 'ar' | 'setMsg'>;
}) {
  const { t, ar, setMsg } = context;
  const typeLabels: Record<FieldType, string> = {
    text: t('Texte', 'نص'),
    number: t('Nombre', 'عدد'),
    date: t('Date', 'تاريخ'),
    long: t('Texte long', 'نص طويل'),
  };
  const [settings, setSettings] = useState<ReferenceSettings>({
    categories: [],
    suppliers: [],
    fields: [],
    templates: [],
  });
  const [entries, setEntries] = useState<Entry[]>([]);
  const [token, setToken] = useState('');
  const [qr, setQr] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'auth' | 'error'>('loading');
  const [working, setWorking] = useState(false);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState({
    categories: '',
    fields: '',
    supplierName: '',
    supplierZone: '',
  });
  const [fieldType, setFieldType] = useState<FieldType>('text');
  const [templateDraft, setTemplateDraft] = useState<TemplateDraft>(emptyTemplate);
  const [templateId, setTemplateId] = useState('');
  const [editing, setEditing] = useState<Entry | null>(null);
  const [form, setForm] = useState<Form>(emptyForm);
  const [newField, setNewField] = useState('');
  const [picker, setPicker] = useState<{ category: string; supplier: string; query: string }>({
    category: '',
    supplier: '',
    query: '',
  });
  const [quick, setQuick] = useState(false);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [acceptToReview, setAcceptToReview] = useState(false);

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

  useEffect(() => {
    fetch('/api/references')
      .then((response) => {
        if (response.status === 401) return setStatus('auth');
        if (!response.ok) throw new Error('load');
        return response.json().then(applyLoaded);
      })
      .catch(() => setStatus('error'));
  }, []);

  // Recharge après une écriture : les listes restent la source affichée.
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
  const usedMessage = (used: number) =>
    t(
      `Utilisé par ${used} référence(s) : modifiez-les avant de le retirer.`,
      `مستعمل فـ ${used} مرجع : بدّلهم قبل ما تحيدو.`,
    );
  const duplicateMessage = () => t('Ce nom existe déjà.', 'الاسم هذا كاين أصلا.');

  // Envoie toujours la forme complète des réglages : le serveur ne retire rien d'autre.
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

  function addCategory() {
    const value = draft.categories.trim();
    if (!value) return;
    if (settings.categories.some((v) => v.toLowerCase() === value.toLowerCase()))
      return setMsg(duplicateMessage());
    setDraft({ ...draft, categories: '' });
    void saveLists({ ...settings, categories: [...settings.categories, value] });
  }

  function removeCategory(value: string) {
    const used = entries.filter((e) => e.category === value).length;
    if (used) return setMsg(usedMessage(used));
    void saveLists({ ...settings, categories: settings.categories.filter((v) => v !== value) });
  }

  function addSupplier() {
    const name = draft.supplierName.trim();
    if (!name) return;
    if (settings.suppliers.some((s) => s.name.toLowerCase() === name.toLowerCase()))
      return setMsg(duplicateMessage());
    const zone = draft.supplierZone.trim();
    setDraft({ ...draft, supplierName: '', supplierZone: '' });
    void saveLists({
      ...settings,
      suppliers: [...settings.suppliers, { name, zone, active: true }],
    });
  }

  function toggleSupplier(name: string) {
    void saveLists({
      ...settings,
      suppliers: settings.suppliers.map((s) => (s.name === name ? { ...s, active: !s.active } : s)),
    });
  }

  function removeSupplier(name: string) {
    const used = entries.filter((e) => e.supplier === name).length;
    if (used) return setMsg(usedMessage(used));
    void saveLists({
      ...settings,
      suppliers: settings.suppliers.filter((s) => s.name !== name),
    });
  }

  function addField() {
    const label = draft.fields.trim();
    if (!label) return;
    const key = fieldKeyFor(
      label,
      settings.fields.map((f) => f.key),
    );
    setDraft({ ...draft, fields: '' });
    void saveLists({ ...settings, fields: [...settings.fields, { key, label, type: fieldType }] });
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
    void saveLists({
      ...settings,
      fields: settings.fields.filter((f) => f.key !== key),
      // Un modèle ne garde pas un champ retiré du dictionnaire.
      templates: settings.templates.map((tp) => ({
        ...tp,
        fields: tp.fields.filter((f) => f.key !== key),
      })),
    });
  }

  // Le formulaire crée un modèle, ou le remplace quand on l'édite (identifiant conservé).
  function saveTemplate() {
    const name = templateDraft.name.trim();
    if (!name) return;
    const fields = settings.fields.flatMap((f) => {
      const mode = templateDraft.fields[f.key] ?? 'none';
      return mode === 'none' ? [] : [{ key: f.key, required: mode === 'required' }];
    });
    const id =
      templateId ||
      fieldKeyFor(
        name,
        settings.templates.map((tp) => tp.id),
      );
    const next: ReferenceTemplate = {
      id,
      name,
      category: templateDraft.category.trim(),
      supplier: templateDraft.supplier.trim(),
      fields,
    };
    const templates = templateId
      ? settings.templates.map((tp) => (tp.id === templateId ? next : tp))
      : [...settings.templates, next];
    setTemplateDraft(emptyTemplate);
    setTemplateId('');
    void saveLists({ ...settings, templates });
  }

  function editTemplate(tp: ReferenceTemplate) {
    setTemplateId(tp.id);
    setTemplateDraft({
      name: tp.name,
      category: tp.category,
      supplier: tp.supplier,
      fields: Object.fromEntries(
        tp.fields.map((f) => [f.key, f.required ? 'required' : 'optional']),
      ),
    });
  }

  function duplicateTemplate(tp: ReferenceTemplate) {
    if (settings.templates.length >= MAX_TEMPLATES)
      return setMsg(
        t(`Modèles : ${MAX_TEMPLATES} maximum.`, `النماذج : ${MAX_TEMPLATES} كحد أقصى.`),
      );
    const suffix = t(' (copie)', ' (نسخة)');
    const id = fieldKeyFor(
      tp.name,
      settings.templates.map((c) => c.id),
    );
    void saveLists({
      ...settings,
      templates: [...settings.templates, { ...tp, id, name: (tp.name + suffix).slice(0, 120) }],
    });
  }

  function removeTemplate(id: string) {
    if (templateId === id) {
      setTemplateId('');
      setTemplateDraft(emptyTemplate);
    }
    void saveLists({ ...settings, templates: settings.templates.filter((tp) => tp.id !== id) });
  }

  const addFieldFromForm = (label: string) => {
    const clean = label.trim();
    if (!clean) return;
    const key = fieldKeyFor(
      clean,
      settings.fields.map((f) => f.key),
    );
    setForm({ ...form, data: { ...form.data, [key]: '' } });
    if (templateId)
      setTemplateDraft({
        ...templateDraft,
        fields: { ...templateDraft.fields, [key]: 'optional' },
      });
    void saveLists({
      ...settings,
      fields: [...settings.fields, { key, label: clean, type: 'text' }],
    });
  };

  async function addCatalog() {
    setWorking(true);
    try {
      const body = await post({ action: 'addCatalog' });
      setSettings(body.settings);
      setMsg(t('Catalogue vérifié ajouté.', 'الكتالوج المتحقق منو تزاد.'));
    } catch (error) {
      fail(error, fallbackSave);
    } finally {
      setWorking(false);
    }
  }

  const activeTemplate = settings.templates.find((tp) => tp.id === templateId);
  const requiredKeys = new Set(
    activeTemplate?.fields.filter((f) => f.required).map((f) => f.key) ?? [],
  );
  const categories = [
    ...new Set([...settings.categories, ...settings.templates.map((tp) => tp.category)]),
  ].filter(Boolean);
  const suppliers = [
    ...new Set([
      ...settings.suppliers.map((s) => s.name),
      ...settings.templates.map((tp) => tp.supplier),
    ]),
  ].filter(Boolean);
  const library: ReferenceTemplate[] = [
    FIELDS_ONLY_TEMPLATE,
    ...settings.templates,
    ...supplierTemplates(settings.suppliers, settings.templates, picker.category),
  ];
  const shownTemplates = filterTemplates(library, settings.fields, picker);
  const pickerSuppliers = picker.category
    ? suppliers.filter((name) =>
        library.some(
          (tp) =>
            normalizeSearch(tp.supplier) === normalizeSearch(name) &&
            (!tp.category || normalizeSearch(tp.category) === normalizeSearch(picker.category)),
        ),
      )
    : suppliers;
  // Ordre du formulaire : champs du modèle en tête, puis les autres champs du compte.
  const formKeys = [
    ...new Set([
      ...(activeTemplate?.fields.map((f) => f.key) ?? []),
      ...settings.fields.map((f) => f.key),
    ]),
  ].filter((k) => settings.fields.some((f) => f.key === k));

  function pickTemplate(id: string) {
    setTemplateId(id);
    const picked = library.find((tp) => tp.id === id);
    if (!picked) return;
    setForm((current) => ({
      ...current,
      category: picked.category || current.category,
      supplier: picked.supplier || current.supplier,
      data: Object.fromEntries(
        [...picked.fields.map((f) => f.key), ...Object.keys(current.data)].map((k) => [
          k,
          current.data[k] ?? '',
        ]),
      ),
    }));
  }

  function openForm(entry?: Entry) {
    setEditing(entry ?? null);
    setTemplateId('');
    setNewField('');
    setForm({
      category: entry?.category ?? (picker.category || ''),
      supplier: entry?.supplier ?? (picker.supplier || ''),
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
    setTemplateId('');
    setNewField('');
    setForm(emptyForm);
  }

  async function saveEntry(event: FormEvent) {
    event.preventDefault();
    const missing = settings.fields.find(
      (f) => requiredKeys.has(f.key) && !(form.data[f.key] ?? '').trim(),
    );
    if (missing)
      return setMsg(t(`Champ obligatoire : ${missing.label}`, `الحقل ضروري : ${missing.label}`));
    // Les valeurs de champs inconnus des réglages actuels sont conservées.
    const data: Record<string, Value> = editing ? { ...editing.data } : {};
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
      if (editing) await post({ action: 'updateEntry', id: editing.id, entry });
      else await post({ action: 'createEntry', entry });
      if (quick && !editing) {
        // Saisie rapide : l'en-tête (modèle, catégorie, fournisseur) reste, les champs sont vidés.
        setForm({
          ...form,
          reference: '',
          label: '',
          data: Object.fromEntries(Object.keys(form.data).map((k) => [k, ''])),
        });
        setMsg(t('Référence enregistrée. Saisissez la suivante.', 'المرجع تسجل. دخّل اللي موراه.'));
      } else {
        closeForm();
        setMsg(t('Référence enregistrée.', 'المرجع تسجل.'));
      }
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
      if (editing?.id === entry.id) closeForm();
      await load();
    } catch (error) {
      fail(error, failure('Suppression impossible.', 'ما قدرناش نمسحو.'));
    } finally {
      setWorking(false);
    }
  }

  // Lit le fichier et montre le compte des lignes « à vérifier » avant l'import.
  async function chooseImport(file: File) {
    try {
      const document = JSON.parse(await file.text());
      const rows: any[] = Array.isArray(document?.entries)
        ? document.entries
        : Array.isArray(document?.records)
          ? document.records
          : [];
      const toReview = rows.filter((row) => row?.validation_status === 'to_review').length;
      setAcceptToReview(false);
      setPreview({ document, total: rows.length, toReview });
    } catch (error) {
      if (error instanceof SyntaxError)
        setMsg(t('Fichier JSON invalide.', 'الملف ماشي JSON صحيح.'));
      else fail(error, failure('Import impossible.', 'ما قدرناش ندخلو الملف.'));
    }
  }

  async function confirmImport() {
    if (!preview) return;
    setWorking(true);
    try {
      const body = await post({
        action: 'import',
        document: preview.document,
        acceptToReview,
      });
      setPreview(null);
      setMsg(
        t(
          `${body.imported} référence(s) importée(s), ${body.skipped} écartée(s).`,
          `تزادو ${body.imported} مرجع، وتحيدو ${body.skipped}.`,
        ),
      );
      await load();
    } catch (error) {
      fail(error, failure('Import impossible.', 'ما قدرناش ندخلو الملف.'));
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

  const importCount = preview
    ? acceptToReview
      ? preview.total
      : preview.total - preview.toReview
    : 0;

  return (
    <section className="panel references">
      <h2>{t('Mes références', 'المراجع ديالي')}</h2>
      <p className="hint">
        {t(
          'Saisie manuelle de vos références, avec catégories, fournisseurs, modèles et champs personnalisés.',
          'كتسجل المراجع بيدك، مع الفئات والمورّدين والنماذج والحقول اللي بغيتي.',
        )}
      </p>

      <div className="reference-actions">
        <button className="secondary small" disabled={working} onClick={() => void addCatalog()}>
          {t('Ajouter le catalogue vérifié', 'زيد الكتالوج المتحقق منو')}
        </button>
        <span className="hint">
          {t(
            'Ajoute les modèles, champs et fournisseurs vérifiés absents de vos listes. Rien n’est remplacé.',
            'كيزيد النماذج والحقول والمورّدين المتحقق منهم اللي ماكاينينش فاللوائح ديالك. ما كيتبدل والو.',
          )}
        </span>
      </div>

      <div className="reference-lists">
        <div className="reference-list">
          <h3>{t('Catégories', 'الفئات')}</h3>
          <div className="reference-chips">
            {settings.categories.length === 0 && (
              <p className="hint">{t('Aucun pour le moment.', 'ما كاين حتى واحد دابا.')}</p>
            )}
            {settings.categories.map((value) => (
              <span key={value} className="reference-chip">
                {value}
                <button
                  type="button"
                  aria-label={t(`Retirer ${value}`, `حيد ${value}`)}
                  disabled={working}
                  onClick={() => removeCategory(value)}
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
              addCategory();
            }}
          >
            <input
              value={draft.categories}
              maxLength={120}
              aria-label={t('Catégories', 'الفئات')}
              onChange={(e) => setDraft({ ...draft, categories: e.target.value })}
            />
            <button className="secondary small" disabled={working || !draft.categories.trim()}>
              <Plus size={16} />
              {t('Ajouter', 'زيد')}
            </button>
          </form>
        </div>

        <div className="reference-list">
          <h3>{t('Fournisseurs', 'المورّدين')}</h3>
          <div className="reference-chips">
            {settings.suppliers.length === 0 && (
              <p className="hint">{t('Aucun pour le moment.', 'ما كاين حتى واحد دابا.')}</p>
            )}
            {settings.suppliers.map((s) => (
              <span
                key={s.name}
                className="reference-chip"
                data-inactive={s.active ? undefined : 'true'}
              >
                {s.name}
                {s.zone ? ` · ${s.zone}` : ''}
                <button
                  type="button"
                  className="reference-chip-text"
                  disabled={working}
                  onClick={() => toggleSupplier(s.name)}
                >
                  {s.active ? t('Désactiver', 'وقّف') : t('Activer', 'فعّل')}
                </button>
                <button
                  type="button"
                  aria-label={t(`Retirer ${s.name}`, `حيد ${s.name}`)}
                  disabled={working}
                  onClick={() => removeSupplier(s.name)}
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
              addSupplier();
            }}
          >
            <input
              value={draft.supplierName}
              maxLength={120}
              aria-label={t('Nom du fournisseur', 'اسم المورّد')}
              onChange={(e) => setDraft({ ...draft, supplierName: e.target.value })}
            />
            <input
              value={draft.supplierZone}
              maxLength={120}
              aria-label={t('Zone (facultatif)', 'المنطقة (اختياري)')}
              onChange={(e) => setDraft({ ...draft, supplierZone: e.target.value })}
            />
            <button className="secondary small" disabled={working || !draft.supplierName.trim()}>
              <Plus size={16} />
              {t('Ajouter', 'زيد')}
            </button>
          </form>
        </div>

        <div className="reference-list">
          <h3>{t('Champs', 'الحقول')}</h3>
          <div className="reference-chips">
            {settings.fields.length === 0 && (
              <p className="hint">{t('Aucun champ pour le moment.', 'ما كاين حتى حقل دابا.')}</p>
            )}
            {settings.fields.map((field) => (
              <span key={field.key} className="reference-chip">
                {field.label} · {typeLabels[field.type]}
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
            <select
              value={fieldType}
              aria-label={t('Type de champ', 'نوع الحقل')}
              onChange={(e) => setFieldType(e.target.value as FieldType)}
            >
              {FIELD_TYPES.map((ty) => (
                <option key={ty} value={ty}>
                  {typeLabels[ty]}
                </option>
              ))}
            </select>
            <button className="secondary small" disabled={working || !draft.fields.trim()}>
              <Plus size={16} />
              {t('Ajouter', 'زيد')}
            </button>
          </form>
        </div>

        <div className="reference-list reference-list-wide">
          <h3>{t('Modèles', 'النماذج')}</h3>
          <p className="hint">
            {t(
              'Image de la facture du client : les champs du modèle sont modifiables un par un.',
              'مثال ديال الفاتورة : حقول النموذج تقدر تبدل كل واحد.',
            )}
          </p>
          <ul className="reference-templates">
            {settings.templates.length === 0 && (
              <li className="hint">
                {t('Aucun modèle pour le moment.', 'ما كاين حتى نموذج دابا.')}
              </li>
            )}
            {settings.templates.map((tp) => (
              <li key={tp.id} className="reference-template">
                <span>
                  <strong>{tp.name}</strong>
                  <small>
                    {[
                      tp.category,
                      tp.supplier,
                      t(`${tp.fields.length} champ(s)`, `${tp.fields.length} حقل`),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                </span>
                <span className="reference-template-actions">
                  <button
                    type="button"
                    className="secondary small"
                    aria-label={t(`Modifier ${tp.name}`, `بدّل ${tp.name}`)}
                    disabled={working}
                    onClick={() => editTemplate(tp)}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    type="button"
                    className="secondary small"
                    aria-label={t(`Dupliquer ${tp.name}`, `نسخ ${tp.name}`)}
                    disabled={working}
                    onClick={() => duplicateTemplate(tp)}
                  >
                    <Copy size={16} />
                  </button>
                  <button
                    type="button"
                    className="secondary small"
                    aria-label={t(`Retirer ${tp.name}`, `حيد ${tp.name}`)}
                    disabled={working}
                    onClick={() => removeTemplate(tp.id)}
                  >
                    <X size={16} />
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <form
            className="reference-template-form"
            onSubmit={(e) => {
              e.preventDefault();
              saveTemplate();
            }}
          >
            <input
              value={templateDraft.name}
              maxLength={120}
              placeholder={t('Nom du modèle', 'اسم النموذج')}
              aria-label={t('Nom du modèle', 'اسم النموذج')}
              onChange={(e) => setTemplateDraft({ ...templateDraft, name: e.target.value })}
            />
            <input
              list="reference-categories"
              value={templateDraft.category}
              maxLength={120}
              placeholder={t('Catégorie (facultatif)', 'الفئة (اختياري)')}
              aria-label={t('Catégorie du modèle', 'فئة النموذج')}
              onChange={(e) => setTemplateDraft({ ...templateDraft, category: e.target.value })}
            />
            <input
              list="reference-suppliers"
              value={templateDraft.supplier}
              maxLength={120}
              placeholder={t('Fournisseur (facultatif)', 'المورّد (اختياري)')}
              aria-label={t('Fournisseur du modèle', 'مورّد النموذج')}
              onChange={(e) => setTemplateDraft({ ...templateDraft, supplier: e.target.value })}
            />
            {settings.fields.length === 0 && (
              <p className="hint">{t('Ajoutez d’abord des champs.', 'زيد الحقول الأول.')}</p>
            )}
            {settings.fields.map((f) => (
              <label key={f.key} className="field">
                {f.label}
                <select
                  value={templateDraft.fields[f.key] ?? 'none'}
                  onChange={(e) =>
                    setTemplateDraft({
                      ...templateDraft,
                      fields: { ...templateDraft.fields, [f.key]: e.target.value as TemplateMode },
                    })
                  }
                >
                  <option value="none">{t('Non inclus', 'ماشي ضمن')}</option>
                  <option value="optional">{t('Facultatif', 'اختياري')}</option>
                  <option value="required">{t('Obligatoire', 'ضروري')}</option>
                </select>
              </label>
            ))}
            <button className="secondary small" disabled={working || !templateDraft.name.trim()}>
              <Plus size={16} />
              {templateId
                ? t('Enregistrer le modèle', 'سجّل النموذج')
                : t('Ajouter le modèle', 'زيد النموذج')}
            </button>
            {templateId && (
              <button
                type="button"
                className="secondary small"
                onClick={() => {
                  setTemplateId('');
                  setTemplateDraft(emptyTemplate);
                }}
              >
                {t('Annuler', 'سالي')}
              </button>
            )}
          </form>
        </div>
      </div>

      {(editing || templateId) && (
        <form className="reference-form" onSubmit={saveEntry}>
          <h3>
            {editing
              ? t('Modifier la référence', 'بدّل المرجع')
              : t('Nouvelle référence', 'مرجع جديد')}
          </h3>
          <div className="reference-grid">
            {editing ? (
              <p className="hint reference-wide">
                {t(
                  'Les valeurs restent enregistrées même si le modèle est modifié ensuite.',
                  'القيم كتبقى مسجلة حتى إلا تبدل النموذج من بعد.',
                )}
              </p>
            ) : (
              <label className="field">
                {t('Modèle prédéfini', 'نموذج جاهز')}
                <select value={templateId} onChange={(e) => pickTemplate(e.target.value)}>
                  <option value="">{t('Référence libre', 'مرجع حر')}</option>
                  {library
                    .filter((tp) => tp.id !== FIELDS_ONLY_TEMPLATE.id)
                    .map((tp) => (
                      <option key={tp.id} value={tp.id}>
                        {[tp.name, tp.category].filter(Boolean).join(' · ')}
                      </option>
                    ))}
                </select>
              </label>
            )}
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
            {formKeys.map((key) => {
              const field = settings.fields.find((c) => c.key === key)!;
              const value = form.data[field.key] ?? '';
              const update = (v: string) =>
                setForm({ ...form, data: { ...form.data, [field.key]: v } });
              return (
                <label
                  key={field.key}
                  className={field.type === 'long' ? 'field reference-wide' : 'field'}
                >
                  {requiredKeys.has(field.key) ? `${field.label} *` : field.label}
                  {field.type === 'long' ? (
                    <textarea
                      value={value}
                      maxLength={1000}
                      rows={3}
                      required={requiredKeys.has(field.key)}
                      onChange={(e) => update(e.target.value)}
                    />
                  ) : (
                    <input
                      type={
                        field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'
                      }
                      value={value}
                      maxLength={field.type === 'text' ? 1000 : undefined}
                      required={requiredKeys.has(field.key)}
                      onChange={(e) => update(e.target.value)}
                    />
                  )}
                </label>
              );
            })}
            <div className="reference-wide reference-add">
              <input
                value={newField}
                maxLength={120}
                placeholder={t('Nouveau champ, ex. Quartier', 'حقل جديد، مثلا الحي')}
                aria-label={t('Nom du nouveau champ', 'اسم الحقل الجديد')}
                onChange={(e) => setNewField(e.target.value)}
              />
              <button
                type="button"
                className="secondary small"
                disabled={working || !newField.trim()}
                onClick={() => {
                  addFieldFromForm(newField);
                  setNewField('');
                }}
              >
                <Plus size={16} />
                {t('Ajouter ce champ', 'زيد هاد الحقل')}
              </button>
            </div>
          </div>
          <datalist id="reference-categories">
            {categories.map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
          <datalist id="reference-suppliers">
            {settings.suppliers
              .filter((s) => s.active)
              .map((s) => (
                <option key={s.name} value={s.name} />
              ))}
          </datalist>
          <div className="reference-actions">
            <button className="primary small" disabled={working}>
              {t('Enregistrer', 'سجّل')}
            </button>
            <button type="button" className="secondary small" onClick={closeForm}>
              {t('Annuler', 'سالي')}
            </button>
            {!editing && (
              <label className="reference-confirm">
                <input
                  type="checkbox"
                  checked={quick}
                  onChange={(e) => setQuick(e.target.checked)}
                />
                {t('Enchaîner plusieurs contrats', 'زيد غيرو من بعد')}
              </label>
            )}
          </div>
        </form>
      )}

      {preview && (
        <div className="reference-form">
          <h3>{t('Aperçu de l’import', 'شوف الاستيراد')}</h3>
          <p className="hint">
            {t(
              `${preview.total} référence(s) dans le fichier, ${importCount} seront importée(s).`,
              `${preview.total} مرجع فالملف، غادي يتزادو ${importCount}.`,
            )}
          </p>
          {preview.toReview > 0 && (
            <>
              <p className="hint">
                {t(
                  `${preview.toReview} ligne(s) à vérifier : écartée(s) par défaut.`,
                  `${preview.toReview} سطر خاصو تتحقق منو : تحيدو بصفة افتراضية.`,
                )}
              </p>
              <label className="reference-confirm">
                <input
                  type="checkbox"
                  checked={acceptToReview}
                  onChange={(e) => setAcceptToReview(e.target.checked)}
                />
                {t(
                  'J’ai vérifié ces lignes, les importer aussi',
                  'تأكدت من هاد السطور، دخّلهم كذلك',
                )}
              </label>
            </>
          )}
          <div className="reference-actions">
            <button
              className="primary small"
              disabled={working}
              onClick={() => void confirmImport()}
            >
              {t('Importer', 'دخّل')}
            </button>
            <button
              type="button"
              className="secondary small"
              disabled={working}
              onClick={() => setPreview(null)}
            >
              {t('Annuler', 'سالي')}
            </button>
          </div>
        </div>
      )}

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
              if (file) void chooseImport(file);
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

      <div className="reference-picker">
        <label className="field">
          {t('Catégorie', 'الفئة')}
          <select
            value={picker.category}
            onChange={(e) => setPicker({ ...picker, category: e.target.value, supplier: '' })}
          >
            <option value="">{t('Toutes les catégories', 'جميع الفئات')}</option>
            {categories.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {t('Fournisseur ou organisme', 'المورّد ولا المؤسسة')}
          <select
            value={picker.supplier}
            onChange={(e) => setPicker({ ...picker, supplier: e.target.value })}
          >
            <option value="">{t('Tous', 'الكل')}</option>
            {pickerSuppliers.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {t('Rechercher un modèle', 'قلّب على نموذج')}
          <input
            type="search"
            value={picker.query}
            aria-label={t('Rechercher un modèle', 'قلّب على نموذج')}
            onChange={(e) => setPicker({ ...picker, query: e.target.value })}
          />
        </label>
        <p className="hint reference-wide">
          {t(
            'Choisissez un modèle prédéfini, ou gardez la saisie libre.',
            'ختار نموذج جاهز، ولا خلّي التسجيل الحر.',
          )}
        </p>
        <ul className="reference-model-grid">
          {shownTemplates.map((tp) => (
            <li key={tp.id}>
              <button
                type="button"
                className="reference-model"
                aria-label={
                  tp.id === FIELDS_ONLY_TEMPLATE.id
                    ? t('Référence libre', 'مرجع حر')
                    : t(`Nouvelle référence : ${tp.name}`, `مرجع جديد : ${tp.name}`)
                }
                disabled={working}
                onClick={() => {
                  setQuick(false);
                  openForm();
                  pickTemplate(tp.id);
                }}
              >
                <strong>
                  {tp.id === FIELDS_ONLY_TEMPLATE.id ? t('Référence libre', 'مرجع حر') : tp.name}
                </strong>
                <small>
                  {tp.id === FIELDS_ONLY_TEMPLATE.id
                    ? t(
                        'Vos propres catégorie, fournisseur et champs',
                        'الفئة والمورّد والحقول اللي بغيتي',
                      )
                    : [tp.category, tp.supplier].filter(Boolean).join(' · ') ||
                      t('Sans catégorie', 'بلا فئة')}
                </small>
              </button>
            </li>
          ))}
        </ul>
        {shownTemplates.length === 0 && (
          <p className="hint">{t('Aucun modèle ne correspond.', 'ما كاين حتى نموذج كيوافق.')}</p>
        )}
      </div>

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
