/** Chemins de l'application, au même endroit pour ne jamais les écrire en dur ailleurs. */
export const ROUTES = {
  home: '/',
  health: '/health',

  // Entrée (layout en deux colonnes)
  login: '/connexion',
  activation: '/activation',
  forgotPassword: '/mot-de-passe-oublie',
  resetPassword: '/reinitialisation',

  // Public
  verification: '/verification',

  // Espace Super Admin
  admin: '/admin',
  adminOrganisations: '/admin/organisations',
  adminNewOrganisation: '/admin/organisations/nouvelle',
  adminModels: '/admin/modeles',
  adminProfile: '/admin/profil',

  // Espace organisation
  app: '/app',
  profile: '/app/profil',
  documents: '/app/documents',
  newDocument: '/app/documents/nouveau',
  archives: '/app/archives',
  members: '/app/membres',
  toValidate: '/app/a-valider',
  assignments: '/app/affectations',
  configuration: '/app/configuration',
  /** Onboarding : configuration de départ de l'organisation par son SG. */
  onboarding: '/app/demarrage',
} as const;

/** Onglet de la configuration, ex. /app/configuration?onglet=commissions. */
export const configurationPath = (tab: 'identite' | 'mandats' | 'commissions' | 'gabarits') =>
  `${ROUTES.configuration}?onglet=${tab}`;

/** Fiche d'une organisation (Super Admin). */
export const adminOrganisationPath = (id: number | string) => `/admin/organisations/${id}`;

/** Démarrer un document d'un type donné (maquettes 07 à 10), ex. /app/documents/nouveau/dpj. */
export const newDocumentPath = (type: string) => `${ROUTES.newDocument}/${type.toLowerCase()}`;

/** Page d'un document (maquettes 11 à 16, 21). */
export const documentPath = (id: number | string) => `${ROUTES.documents}/${id}`;

/** Examen d'une soumission par le SG (maquettes 19, 20, 22). */
export const reviewPath = (id: number | string) => `${ROUTES.toValidate}/${id}`;

/** Version archivée d'un document (maquette 24). Sans `version` : la dernière archivée. */
export const archivePath = (id: number | string, version?: number) =>
  `${ROUTES.archives}/${id}${version ? `?version=${version}` : ''}`;

/** Vérification publique d'un code, lancée dès l'ouverture (maquettes 27 et 28). */
export const verificationPath = (code: string) =>
  `${ROUTES.verification}?code=${encodeURIComponent(code)}`;

/** Signature d'un document (maquette 15). */
export const signDocumentPath = (id: number | string) => `${ROUTES.documents}/${id}/signer`;
