// Fonctionnalité « documents » : du choix du type au document signé (côté auteur).
// Liste, création, questionnaire et brouillon passent par l'API (lot 5). La signature,
// l'examen et les archives s'appuient encore sur les données de démo (lot 6).
export { useActiveTemplates, useDocuments } from './api';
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
export type { SignatureInfo } from './demo';
export type { DocumentSection, DocumentSummary } from './types';
export { DocumentPage } from './pages/DocumentPage';
export { DocumentsPage } from './pages/DocumentsPage';
export { NewDocumentPage } from './pages/NewDocumentPage';
export { StartDocumentPage } from './pages/StartDocumentPage';
