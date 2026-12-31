// Fonctionnalité « documents » : du choix du type au document signé (côté auteur).
// Tout passe par l'API : liste, création, questionnaire et brouillon (lot 5), signature,
// versions et Word signé (lot 6), procuration générée par l'API (lot 7), modèles généraux,
// tableaux et rédaction par IA (lot 8).
export {
  signatureImageUrl,
  toStatus,
  useActiveTemplates,
  useDocument,
  useDocuments,
  useSignDocument,
  versionFileUrl,
} from './api';
export { DocumentFilters } from './components/DocumentFilters';
export { DocumentHeader } from './components/DocumentHeader';
export { DocumentPaper } from './components/DocumentPaper';
export { DocumentTable } from './components/DocumentTable';
export { DocumentTypeGrid } from './components/DocumentTypeGrid';
export { SignatureReceipt } from './components/SignatureReceipt';
export { VersionHistory } from './components/VersionHistory';
export { toPaper } from './types';
export type {
  DocumentDetail,
  DocumentSection,
  DocumentSummary,
  DraftSection,
  ReviewInfo,
  SignatureInfo,
} from './types';
export { DocumentPage } from './pages/DocumentPage';
export { DocumentsPage } from './pages/DocumentsPage';
export { NewDocumentPage } from './pages/NewDocumentPage';
export { StartDocumentPage } from './pages/StartDocumentPage';
