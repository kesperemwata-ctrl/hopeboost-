# HOPE BOOST — Spécification de Sécurité Firestore (Phase 0)

## 1. Invariants de Données
1. Une commande (`/orders/{orderId}`) ne peut être créée que par un utilisateur authentifié avec email vérifié, dont `ownerUid == request.auth.uid`, et au statut initial `en_attente_de_paiement`.
2. Aucune donnée sensible ou PII client (`customerPhone`, `customerEmail`, `targetLink`) n'est lisible par un autre client. Seul le propriétaire (`ownerUid == request.auth.uid`) ou un administrateur vérifié (`isAdmin()`) peut lire une commande.
3. Les prix et services (`/services/{serviceId}`, `/settings/{settingId}`) sont publics en lecture pour la boutique mais modifiables exclusivement par un administrateur vérifié.
4. Les champs `ownerUid`, `createdAt` et `orderNumber` sont immuables après création.
5. Les états terminaux (`termine`, `annule`) sont verrouillés contre toute modification client.
6. Aucun champ de mot de passe social n'existe ni n'est autorisé dans les schémas (`hasOnly`).

## 2. Les 12 Payloads Malveillants ("Dirty Dozen")
1. Création de commande anonyme (`request.auth == null`) -> `PERMISSION_DENIED`.
2. Usurpation d'identité (`ownerUid != request.auth.uid`) -> `PERMISSION_DENIED`.
3. Bypass de statut initial (`status: "paye"` à la création) -> `PERMISSION_DENIED`.
4. Injection de champ fantôme ("Shadow Field" `isPaidVerified: true`) -> `PERMISSION_DENIED`.
5. Falsification de timestamp (`createdAt` différent de `request.time`) -> `PERMISSION_DENIED`.
6. Injection de mot de passe ou champ non autorisé (`socialPassword: "123"`) -> `PERMISSION_DENIED`.
7. Modification de tarif `/services/{id}` par un non-administrateur -> `PERMISSION_DENIED`.
8. Escalade de privilège en écrivant `/admins/{uid}` -> `PERMISSION_DENIED`.
9. Lecture (`get` ou `list`) d'une commande appartenant à un autre utilisateur -> `PERMISSION_DENIED`.
10. Passage direct par un client de `en_attente_de_paiement` à `termine` -> `PERMISSION_DENIED`.
11. Modification d'une commande déjà `termine` par un client -> `PERMISSION_DENIED`.
12. Injection de chaîne > 1 Ko dans un ID de document (`isValidId`) ou dans `targetLink` -> `PERMISSION_DENIED`.
