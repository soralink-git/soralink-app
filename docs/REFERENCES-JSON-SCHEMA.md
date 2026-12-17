# Schéma d'importation / exportation JSON — Mes Références (`soralink_references` v1.0)

Ce document définit le contrat JSON officiel utilisé à l'identique par :

1. Le compte **Gemini** externe de l'administrateur lors de l'extraction de factures ou avis.
2. L'**importateur JSON** de SoraLink (`/admin/references`).
3. L'**exportateur JSON** de SoraLink.

Aucune intégration API Gemini ni aucun OCR ne tourne dans SoraLink. Le fichier JSON est produit manuellement côté administrateur puis vérifié dans l'interface d'aperçu avant enregistrement en base D1.

---

## 1. Structure générale (`version: "1.0"`)

```json
{
  "format": "soralink_references",
  "version": "1.0",
  "exported_at": "2026-12-17T12:00:00.000Z",
  "client": {
    "full_name": "Nom du client (optionnel à l'import)",
    "phone": "+212600000000",
    "account_email": "client@exemple.ma"
  },
  "records": [
    {
      "category": "Électricité",
      "subcategory": "Basse tension",
      "provider": "ONEE / Lydec / Redal / Amendis / SRM",
      "contract_type": "Abonnement résidentiel",
      "contract_name": "Maison principale",
      "fields": {
        "reference_client": "123456789",
        "numero_contrat": "987654",
        "numero_compteur": "456789"
      },
      "field_labels": {
        "reference_client": "Référence client",
        "numero_contrat": "Numéro de contrat",
        "numero_compteur": "Numéro de compteur"
      },
      "missing_fields": [],
      "uncertain_fields": [],
      "notes": "Facture mensuelle vérifiée",
      "source": "gemini_invoice",
      "validation_status": "to_review"
    }
  ]
}
```

### Règles strictes du schéma

- **`format`** : doit valoir exactement `"soralink_references"`.
- **`version`** : doit valoir exactement `"1.0"`.
- **`records`** : tableau d'au moins 1 contrat/référence (plusieurs catégories et plusieurs contrats par catégorie autorisés).
- **`category`** : chaîne obligatoire (ex. `"Eau"`, `"Électricité"`, `"Internet"`, `"Téléphone"`, `"Télévision"`, `"Taxes"`, `"Impôts"`, `"Vignette"`, `"Assurance"`, `"Crédit"`, ou toute nouvelle catégorie).
- **`provider`** : chaîne facultative (peut être vide `""` si aucun fournisseur prédéfini).
- **`contract_name`** : chaîne obligatoire identifiant le contrat ou point de service (ex. `"Maison principale"`, `"Compteur magasin 2"`, `"Ligne fibre bureau"`).
- **`fields`** : objet clé/valeur (`Record<string, string | number>`) contenant uniquement les références réellement lues. **Les valeurs absentes ne doivent jamais être inventées.**
- **`field_labels`** _(optionnel)_ : libellés lisibles des clés personnalisées si Gemini ou un export ajoute de nouveaux champs.
- **`missing_fields`** _(optionnel)_ : liste des clés attendues mais illisibles ou absentes sur la facture.
- **`uncertain_fields`** _(optionnel)_ : liste des clés dont la lecture est douteuse (flou, rature, ambiguïté OCR).
- **`source`** : `"gemini_invoice" | "manual" | "json_import"` (défaut `"gemini_invoice"`).
- **`validation_status`** : `"to_review" | "verified"` (défaut `"to_review"` à l'import Gemini).

---

## 2. Prompt recommandé pour Gemini (compte externe administrateur)

```text
Tu es un assistant d'extraction stricte de références de facturation pour SoraLink.
Analyse les images ou PDF de factures ci-joints et produis UNIQUEMENT un objet JSON valide respectant exactement le format "soralink_references" version "1.0" ci-dessous.

RÈGLES IMPÉRATIVES :
1. N'invente JAMAIS une référence, un numéro de contrat, un compteur ou un fournisseur absent ou illisible.
2. Si une valeur est absente, ne l'ajoute pas dans "fields" (ou liste la clé dans "missing_fields").
3. Si une valeur est partiellement lisible ou incertaine, mets-la dans "fields" et ajoute exactement sa clé dans "uncertain_fields".
4. Utilise des clés techniques en snake_case ASCII sans accents dans "fields" (ex: reference_client, numero_contrat, numero_compteur, numero_ligne, identifiant_paiement, matricule_fiscal, numero_police, immatriculation).
5. Tu peux regrouper plusieurs factures, plusieurs catégories et plusieurs contrats distincts dans le tableau "records".
6. Réponds uniquement avec le JSON brut (aucun texte avant ou après).

MODÈLE EXACT :
{
  "format": "soralink_references",
  "version": "1.0",
  "records": [
    {
      "category": "Electricite",
      "provider": "Nom exact du fournisseur lu sur le document ou chaîne vide",
      "contract_name": "Intitulé court du contrat ou adresse/localisation",
      "fields": {
        "reference_client": "...",
        "numero_contrat": "...",
        "numero_compteur": "..."
      },
      "field_labels": {
        "reference_client": "Référence client",
        "numero_contrat": "Numéro de contrat",
        "numero_compteur": "Numéro de compteur"
      },
      "missing_fields": [],
      "uncertain_fields": [],
      "source": "gemini_invoice",
      "validation_status": "to_review"
    }
  ]
}
```
