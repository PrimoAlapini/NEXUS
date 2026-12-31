import { createBrowserRouter, Navigate } from 'react-router-dom';
import type { LocaleKey } from '@/locales';
import { Spinner } from '@/shared/ui/Spinner';
import { AdminShell } from '../layouts/AdminShell';
import { AppShell } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import { PublicLayout } from '../layouts/PublicLayout';
import { RequireSession } from '../layouts/RequireSession';
import { RouteErrorPage } from '../pages/RouteErrorPage';
import type { RouteHandle } from './handle';
import { ROUTES } from '@/shared/config/routes';

/** Titre de la page, repris par le fil d'Ariane de la barre du haut. */
function title(titleKey: LocaleKey): RouteHandle {
  return { titleKey };
}

export const router = createBrowserRouter([
  {
    // Racine sans chemin : attrape les erreurs de toutes les routes, layouts compris.
    errorElement: <RouteErrorPage />,
    HydrateFallback: () => <Spinner fullPage />,
    children: [
      // L'entrée est la connexion ; avec une session, elle renvoie à l'espace du compte.
      { index: true, element: <Navigate to={ROUTES.login} replace /> },

      // ── Entrée : écran en deux colonnes ──
      {
        element: <AuthLayout />,
        children: [
          {
            path: ROUTES.login,
            lazy: async () => ({ Component: (await import('@/features/auth')).LoginPage }),
          },
          {
            path: ROUTES.activation,
            lazy: async () => ({ Component: (await import('@/features/auth')).ActivationPage }),
          },
          {
            path: ROUTES.forgotPassword,
            lazy: async () => ({
              Component: (await import('@/features/auth')).ForgotPasswordPage,
            }),
          },
          {
            path: ROUTES.resetPassword,
            lazy: async () => ({ Component: (await import('@/features/auth')).ResetPasswordPage }),
          },
        ],
      },

      // ── Pages publiques simples ──
      {
        element: <PublicLayout />,
        children: [
          {
            path: ROUTES.verification,
            lazy: async () => ({
              Component: (await import('@/features/verification')).VerificationPage,
            }),
          },
          {
            path: ROUTES.health,
            lazy: async () => {
              const { HealthPage } = await import('../pages/HealthPage');
              return { Component: HealthPage };
            },
          },
          {
            path: '*',
            lazy: async () => {
              const { NotFoundPage } = await import('../pages/NotFoundPage');
              return { Component: NotFoundPage };
            },
          },
        ],
      },

      // ── Espaces connectés ──
      {
        element: <RequireSession />,
        children: [
          // ── Espace Super Admin ──
          {
            path: ROUTES.admin,
            element: <AdminShell />,
            children: [
              { index: true, element: <Navigate to={ROUTES.adminOrganisations} replace /> },
              {
                path: ROUTES.adminOrganisations,
                handle: title('pages.organisations'),
                lazy: async () => ({
                  Component: (await import('@/features/platform')).OrganisationsPage,
                }),
              },
              {
                path: ROUTES.adminNewOrganisation,
                handle: title('pages.newOrganisation'),
                lazy: async () => ({
                  Component: (await import('@/features/platform')).NewOrganisationPage,
                }),
              },
              {
                path: `${ROUTES.adminOrganisations}/:id`,
                handle: title('pages.organisation'),
                lazy: async () => ({
                  Component: (await import('@/features/platform')).OrganisationDetailPage,
                }),
              },
              {
                path: ROUTES.adminModels,
                handle: title('pages.models'),
                lazy: async () => ({
                  Component: (await import('@/features/platform')).ModelsPage,
                }),
              },
              {
                path: ROUTES.adminProfile,
                handle: title('pages.profile'),
                lazy: async () => ({ Component: (await import('@/features/auth')).ProfilePage }),
              },
            ],
          },

          // ── Espace organisation ──
          {
            path: ROUTES.app,
            element: <AppShell />,
            children: [
              {
                index: true,
                handle: title('pages.home'),
                lazy: async () => ({
                  Component: (await import('@/features/organisation')).HomePage,
                }),
              },
              {
                path: ROUTES.profile,
                handle: title('pages.profile'),
                lazy: async () => ({ Component: (await import('@/features/auth')).ProfilePage }),
              },
              {
                path: ROUTES.documents,
                handle: title('pages.documents'),
                lazy: async () => ({
                  Component: (await import('@/features/documents')).DocumentsPage,
                }),
              },
              {
                path: ROUTES.newDocument,
                handle: title('pages.newDocument'),
                lazy: async () => ({
                  Component: (await import('@/features/documents')).NewDocumentPage,
                }),
              },
              {
                path: `${ROUTES.newDocument}/:type`,
                handle: title('pages.startDocument'),
                lazy: async () => ({
                  Component: (await import('@/features/documents')).StartDocumentPage,
                }),
              },
              {
                path: `${ROUTES.documents}/:id`,
                handle: title('pages.document'),
                lazy: async () => ({
                  Component: (await import('@/features/documents')).DocumentPage,
                }),
              },
              {
                path: `${ROUTES.documents}/:id/signer`,
                handle: title('pages.sign'),
                lazy: async () => ({
                  Component: (await import('@/features/signature')).SignDocumentPage,
                }),
              },
              {
                path: ROUTES.archives,
                handle: title('pages.archives'),
                lazy: async () => ({
                  Component: (await import('@/features/supervision')).ArchivesPage,
                }),
              },
              {
                path: `${ROUTES.archives}/:id`,
                handle: title('pages.archive'),
                lazy: async () => ({
                  Component: (await import('@/features/supervision')).ArchivedDocumentPage,
                }),
              },
              {
                path: ROUTES.toValidate,
                handle: title('pages.toValidate'),
                lazy: async () => ({
                  Component: (await import('@/features/supervision')).ToValidatePage,
                }),
              },
              {
                path: `${ROUTES.toValidate}/:id`,
                handle: title('pages.review'),
                lazy: async () => ({
                  Component: (await import('@/features/supervision')).ReviewPage,
                }),
              },
              {
                path: ROUTES.members,
                handle: title('pages.members'),
                lazy: async () => ({ Component: (await import('@/features/members')).MembersPage }),
              },
              {
                path: ROUTES.assignments,
                handle: title('pages.assignments'),
                lazy: async () => ({
                  Component: (await import('@/features/members')).AssignmentsPage,
                }),
              },
              {
                path: ROUTES.configuration,
                handle: title('pages.configuration'),
                lazy: async () => ({
                  Component: (await import('@/features/configuration')).ConfigurationPage,
                }),
              },
              {
                path: ROUTES.onboarding,
                handle: title('pages.onboarding'),
                lazy: async () => ({
                  Component: (await import('@/features/configuration')).OnboardingPage,
                }),
              },
            ],
          },
        ],
      },
    ],
  },
]);
