// Fonctionnalité « documents » : du choix du type au document signé (côté auteur).
// Phase actuelle : pages seulement, avec des données de démo. Plus tard, le contenu
// (questions, plan) viendra du modèle envoyé par l'API, jamais d'un écran par type.
export { DocumentFilters } from './components/DocumentFilters';
export { DocumentHeader } from './components/DocumentHeader';
export { DocumentPaper } from './components/DocumentPaper';
export { DocumentTable } from './components/DocumentTable';
export { DocumentTypeGrid } from './components/DocumentTypeGrid';
export { DrawnSignature } from './components/DrawnSignature';
export { SignatureReceipt } from './components/SignatureReceipt';
export { VersionHistory } from './components/VersionHistory';
export { filterDocuments } from './filter';
export { DEMO_DOCUMENTS, DEMO_RECEIPT, DEMO_SECTIONS, findDemoDocument } from './demo';
export type { DocumentSection, DocumentSummary, SignatureInfo } from './demo';
export { DocumentPage } from './pages/DocumentPage';
export { DocumentsPage } from './pages/DocumentsPage';
export { NewDocumentPage } from './pages/NewDocumentPage';
export { StartDocumentPage } from './pages/StartDocumentPage';
