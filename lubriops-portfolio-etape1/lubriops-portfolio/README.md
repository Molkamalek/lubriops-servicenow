<img src="docs/lubriops-logo.png" width="120" alt="Logo LubriOps">

# LubriOps – ServiceNow × SAP

Application ServiceNow construite pas à pas, une brique par formation, pour digitaliser les demandes d'achat et les réclamations qualité d'une usine de lubrifiants, avec une intégration SAP simulée.

**Auteure :** Malak Mejai, ingénieure SI, 10 ans d'ERP SAP dans l'industrie lourde.
**Instance :** PDI ServiceNow (version Australia), application scoped `x_2331848_lubriops`.
**Données :** entièrement fictives.

## Feuille de route

| Étape | Formations | Statut |
|---|---|---|
| 1. Créer l'application | App Engine Studio, Citizen Developer | ✅ Terminée |
| 2. Automatiser | Flow Designer, Subflows | ⬜ |
| 3. Tester | Automated Test Framework | ⬜ |
| 4. Intégrer SAP | Integration Hub | ⬜ |
| 5. Interface | UI Builder | ⬜ |
| 6. Chatbot | NLU, Virtual Agent | ⬜ |
| 7. IA | AI Search, Now Assist, Agentic AI | ⬜ |

---

## Étape 1 : modèle de données et sécurité

### Modèle de données

| Table | Type | Équivalent SAP |
|---|---|---|
| Article (`x_2331848_lubriops_article`) | Table de référence | Fiche article (MARA) |
| Demande d'achat (`x_2331848_lubriops_demande_d_achat`) | Étend **Task** | Demande / commande d'achat (EBAN, EKKO/EKPO) |
| Réclamation qualité (`x_2331848_lubriops_reclamation_qualite`) | Étend **Task** | Avis qualité (QM) |

Choix de conception :
- **Demande d'achat** et **Réclamation qualité** étendent **Task** : elles héritent du numéro, du statut, de l'affectation, des approbations et des SLA.
- **Article** est une table de référence simple. Le champ **Code article** (18 caractères, comme le MATNR SAP) est son champ d'affichage.
- **Groupe d'achat** est une référence vers les groupes ServiceNow, équivalent du groupe d'achat SAP (EKGRP).
- Numérotation personnalisée : `DA0001001` pour les demandes, `RQ0001001` pour les réclamations.
- Le champ **N° PO SAP** est en lecture seule : il sera rempli par l'intégration SAP à l'étape 4.

![Table Article](docs/etape-1/01-table-article.png)
![Demande d'achat étend Task](docs/etape-1/02-table-demande-achat-extends-task.png)
![Recherche des articles](docs/etape-1/03-recherche-articles-reference-list.png)
![Formulaire de demande](docs/etape-1/04-formulaire-demande-details.png)

### Rôles et groupes

Principe : **rôle → groupe → utilisateur** (les rôles sont donnés aux groupes, jamais directement aux utilisateurs).

```
admin
 ├── acheteur
 │     └── demandeur
 └── qualite
       └── demandeur
```

| Groupe | Rôle |
|---|---|
| Production | demandeur |
| Achats Matières Premières, Achats Emballages, Achats Produits Finis | acheteur |
| Qualité | qualite |

![Rôles](docs/etape-1/06-roles-lubriops.png)
![Hiérarchie du rôle acheteur](docs/etape-1/07-hierarchie-role-acheteur.png)
![Groupe d'achats](docs/etape-1/08-groupe-achats-role.png)

### Sécurité (ACL)

| Qui | Demandes d'achat | Réclamations qualité | Articles |
|---|---|---|---|
| Demandeur | Crée, lit et modifie **ses** demandes ouvertes | Crée, lit et modifie **ses** réclamations ouvertes | Lecture |
| Acheteur | Lit et modifie **toutes** les demandes | — | Gère le référentiel |
| Qualité | — | Lit et traite **toutes** les réclamations, seule à saisir l'action corrective | Lecture |
| Admin LubriOps | Supprime | Supprime | — |

Points notables :
- ACL de champ sur `short_description` et `description` pour passer devant les ACL héritées de Task (ordre d'évaluation : `table.champ` → `parent.champ` → `table.*` → `parent.*`).
- Le champ **N° PO SAP** n'est modifiable que par l'admin LubriOps.
- Les ACL générées automatiquement pour le rôle `user` ont été désactivées.

![ACL de la demande d'achat](docs/etape-1/09-acl-demande-achat.png)

### Tests avec Impersonate

| Utilisateur | Rôle | Résultat |
|---|---|---|
| Abel Tuter | demandeur | Voit uniquement ses demandes ✅ |
| Beth Anglin | acheteur | Voit toutes les demandes, le N° PO SAP reste protégé ✅ |

![Abel ne voit que ses demandes](docs/etape-1/10-test-abel-demandeur-ses-demandes.png)
![Beth voit toutes les demandes](docs/etape-1/11-test-beth-acheteur-toutes-demandes.png)
![N° PO SAP protégé](docs/etape-1/05-formulaire-demande-traitement-po-protege.png)

### Vérification automatique

Le script [`scripts/verif_acl.js`](scripts/verif_acl.js) contrôle les 26 règles ACL attendues et la hiérarchie des rôles (lecture seule, à lancer dans *Scripts - Background*).

![Vérification 26 sur 26](docs/etape-1/13-verification-acl-26-sur-26.png)

### Ce que j'ai appris
- La différence entre **étendre** une table (héritage) et la **référencer** (lien).
- L'importance du **champ d'affichage** et de la vue **Reference List** pour les champs Reference.
- L'ordre d'évaluation des **ACL de champ** et le piège des champs hérités de Task.
- Toujours vérifier les **rôles réels** d'un utilisateur (colonne *Inherited*) avant de modifier une ACL.
