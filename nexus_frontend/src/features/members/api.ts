import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/shared/api';
import { sessionQuery } from '@/shared/session';
import type { Assignments, Member } from './types';

/* Appels des membres et des affectations. Les clés commencent par « members ». */

const keys = {
  all: ['members'],
  list: (search: string) => ['members', 'list', search],
  assignments: (mandateId: number) => ['members', 'assignments', mandateId],
} as const;

export const useMembers = (search: string) =>
  useQuery({
    queryKey: keys.list(search),
    queryFn: async () =>
      (await apiClient.get<Member[]>('/members', { params: search ? { search } : {} })).data,
    placeholderData: keepPreviousData,
  });

export const useAssignments = (mandateId: number) =>
  useQuery({
    queryKey: keys.assignments(mandateId),
    queryFn: async () =>
      (await apiClient.get<Assignments>(`/mandates/${mandateId}/assignments`)).data,
  });

/** Après chaque changement : annuaire, affectations et compte connecté (ses rôles peuvent changer). */
function useRefresh() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: keys.all });
    void queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
  };
}

export function useInvite() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (data: { emails: string[]; orgAdmin: boolean }) =>
      (await apiClient.post<{ invited: string[] }>('/members/invitations', data)).data.invited,
    onSuccess: refresh,
  });
}

export type MemberAction = 'resend' | 'disable' | 'enable' | 'delete';

const ACTIONS: Record<MemberAction, (id: number) => Promise<unknown>> = {
  resend: (id) => apiClient.post(`/members/${id}/invitation`),
  disable: (id) => apiClient.post(`/members/${id}/disable`),
  enable: (id) => apiClient.post(`/members/${id}/enable`),
  delete: (id) => apiClient.delete(`/members/${id}`),
};

export function useMemberAction() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ action, id }: { action: MemberAction; id: number }) => ACTIONS[action](id),
    onSuccess: refresh,
  });
}

export function useSetOrgAdmin() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ id, orgAdmin }: { id: number; orgAdmin: boolean }) =>
      (await apiClient.put<Member>(`/members/${id}/org-admin`, { orgAdmin })).data,
    onSuccess: refresh,
  });
}

/** Les trois changements d'affectation renvoient toutes les affectations du mandat. */
function useAssignmentChange<T>(mandateId: number, request: (input: T) => Promise<Assignments>) {
  const queryClient = useQueryClient();
  const refresh = useRefresh();
  return useMutation({
    mutationFn: request,
    onSuccess: (assignments) => {
      queryClient.setQueryData(keys.assignments(mandateId), assignments);
      refresh();
    },
  });
}

export const useSetOfficer = (mandateId: number) =>
  useAssignmentChange(
    mandateId,
    async ({ commissionId, userId }: { commissionId: number; userId: number | null }) =>
      (await apiClient.put<Assignments>(`/commissions/${commissionId}/officer`, { userId })).data,
  );

export const useAddProjectLead = (mandateId: number) =>
  useAssignmentChange(
    mandateId,
    async (userId: number) =>
      (await apiClient.post<Assignments>(`/mandates/${mandateId}/project-leads`, { userId })).data,
  );

export const useRemoveProjectLead = (mandateId: number) =>
  useAssignmentChange(
    mandateId,
    async (userId: number) =>
      (await apiClient.delete<Assignments>(`/mandates/${mandateId}/project-leads/${userId}`)).data,
  );
