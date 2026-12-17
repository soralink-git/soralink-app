# Importation du catalogue officiel des fournisseurs RIAD M2T

Ce document décrit le format d'importation accepté par l'interface d'administration **Mes Références** (`/admin/references`) pour alimenter et actualiser le catalogue officiel **RIAD M2T** sans perdre les dossiers clients existants.

Aucune liste de fournisseurs RIAD n'est générée artificiellement dans le code : le catalogue est alimenté exclusivement depuis votre export officiel RIAD M2T ou par saisie manuelle complémentaire.

---

## 1. Formats acceptés

- **Excel (`.xlsx`)** : première feuille contenant une ligne d'en-têtes.
- **CSV (`.csv` / `.tsv`)** : encodage UTF-8 (avec ou sans BOM), séparateur `,`, `;` ou tabulation.
- **JSON (`.json`)** : format `soralink_provider_catalog` v1.0 ou tableau JSON de fournisseurs.

---

## 2. Colonnes reconnues (Excel / CSV)

| Colonne         | Alias acceptés                                                | Obligatoire | Description                                                |
| :-------------- | :------------------------------------------------------------ | :---------: | :--------------------------------------------------------- |
| `name`          | `nom`, `nom_officiel`, `fournisseur`, `organisme`, `provider` |     Oui     | Nom officiel du fournisseur / organisme                    |
| `category`      | `categorie`, `catégorie`, `famille`                           |     Non     | Catégorie (créée automatiquement si inconnue)              |
| `subcategory`   | `sous_categorie`, `sous-categorie`, `sous_catégorie`          |     Non     | Sous-catégorie éventuelle                                  |
| `service_type`  | `type_service`, `service`, `type`                             |     Non     | Type de service (ex: Facture, Recharge, Taxe)              |
| `external_code` | `code`, `code_riad`, `id_riad`, `code_fournisseur`            |     Non     | Identifiant officiel RIAD pour la mise à jour sans doublon |
| `fields`        | `champs`, `modele_champs`, `references`, `fields_template`    |     Non     | Liste des champs séparés par `\|` ou `,` (ou JSON)         |
| `logo_url`      | `logo`, `icone`                                               |     Non     | URL ou chemin interne du logo                              |
| `website`       | `site`, `site_web`, `url`                                     |     Non     | Site web officiel                                          |
| `is_active`     | `actif`, `active`, `statut`                                   |     Non     | `1`/`oui`/`actif` ou `0`/`non`/`inactif`                   |
| `verified_at`   | `date_verification`, `verifie_le`                             |     Non     | Date de dernière vérification (`YYYY-MM-DD`)               |

---

## 3. Format JSON officiel (`soralink_provider_catalog` v1.0)

```json
{
  "format": "soralink_provider_catalog",
  "version": "1.0",
  "source": "riad_m2t",
  "verified_at": "2026-12-17",
  "providers": [
    {
      "external_code": "CODE_RIAD",
      "name": "Nom officiel du fournisseur",
      "category": "Électricité",
      "subcategory": "Distribution",
      "service_type": "Paiement de facture",
      "logo_url": "",
      "website": "",
      "is_active": true,
      "fields_template": [
        {
          "field_key": "reference_client",
          "label_fr": "Référence client",
          "label_ar": "مرجع الزبون",
          "field_type": "reference",
          "is_required": true
        },
        {
          "field_key": "numero_contrat",
          "label_fr": "Numéro de contrat",
          "label_ar": "رقم العقد",
          "field_type": "identifier",
          "is_required": false
        }
      ]
    }
  ]
}
```
