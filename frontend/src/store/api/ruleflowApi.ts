import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type {
  AIDraftRequest,
  AIDraftResponse,
  AIStatusResponse,
  AITestResponse,
  ApprovalPolicy,
  ApprovalPolicyInput,
  ApproverConfigInput,
  FieldMetadataInput,
  FieldMetadataListItem,
  HealthResponse,
  MetaResponse,
  Rule,
  RuleInput,
  Submission,
  SubmissionCreateResponse,
  SubmissionPayload,
  ValidationResult,
} from '../../types/ruleflow';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export const ruleflowApi = createApi({
  reducerPath: 'ruleflowApi',
  baseQuery: fetchBaseQuery({
    baseUrl: API_BASE_URL,
  }),
  tagTypes: ['Meta', 'Fields', 'Rules', 'Submissions', 'Policies', 'Approvers', 'AiStatus'],
  endpoints: (builder) => ({
    getHealth: builder.query<HealthResponse, void>({
      query: () => '/api/health',
    }),
    getMeta: builder.query<MetaResponse, void>({
      query: () => '/api/meta',
      providesTags: ['Meta'],
    }),
    getFields: builder.query<FieldMetadataListItem[], void>({
      query: () => '/api/fields',
      providesTags: ['Fields'],
    }),
    saveField: builder.mutation<FieldMetadataListItem, FieldMetadataInput>({
      query: (body) => ({
        url: '/api/fields',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Meta', 'Fields'],
    }),
    deactivateField: builder.mutation<{ ok: boolean }, string>({
      query: (fieldId) => ({
        url: `/api/fields/${encodeURIComponent(fieldId)}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Meta', 'Fields'],
    }),
    getRules: builder.query<Rule[], void>({
      query: () => '/api/rules',
      providesTags: ['Rules'],
    }),
    saveRule: builder.mutation<Rule, RuleInput>({
      query: (body) => ({
        url: '/api/rules',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Rules'],
    }),
    disableRule: builder.mutation<{ ok: boolean }, string>({
      query: (ruleId) => ({
        url: `/api/rules/${encodeURIComponent(ruleId)}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Rules'],
    }),
    validateSubmission: builder.mutation<ValidationResult, SubmissionPayload>({
      query: (body) => ({
        url: '/api/validate',
        method: 'POST',
        body,
      }),
    }),
    getSubmissions: builder.query<Submission[], string>({
      query: (viewer) => `/api/submissions?viewer=${encodeURIComponent(viewer)}`,
      providesTags: ['Submissions'],
    }),
    createSubmission: builder.mutation<
      SubmissionCreateResponse,
      { payload: SubmissionPayload; submittedBy: string }
    >({
      query: ({ payload, submittedBy }) => ({
        url: `/api/submissions?submitted_by=${encodeURIComponent(submittedBy)}`,
        method: 'POST',
        body: payload,
      }),
      invalidatesTags: ['Submissions'],
    }),
    approveSubmission: builder.mutation<
      Submission,
      { id: string; approver: string; comments: string }
    >({
      query: ({ id, approver, comments }) => ({
        url: `/api/submissions/${encodeURIComponent(id)}/approve`,
        method: 'POST',
        body: { approver, comments },
      }),
      invalidatesTags: ['Submissions'],
    }),
    rejectSubmission: builder.mutation<
      Submission,
      { id: string; approver: string; comments: string }
    >({
      query: ({ id, approver, comments }) => ({
        url: `/api/submissions/${encodeURIComponent(id)}/reject`,
        method: 'POST',
        body: { approver, comments },
      }),
      invalidatesTags: ['Submissions'],
    }),
    getApprovalPolicies: builder.query<ApprovalPolicy[], void>({
      query: () => '/api/approval-policies',
      providesTags: ['Policies'],
    }),
    saveApprovalPolicy: builder.mutation<ApprovalPolicy, ApprovalPolicyInput>({
      query: (body) => ({
        url: '/api/approval-policies',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Policies'],
    }),
    deleteApprovalPolicy: builder.mutation<{ deleted: string }, string>({
      query: (id) => ({
        url: `/api/approval-policies/${encodeURIComponent(id)}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Policies'],
    }),
    getApprovers: builder.query<Record<string, string[]>, void>({
      query: () => '/api/approvers',
      providesTags: ['Approvers'],
    }),
    updateApprovers: builder.mutation<ApproverConfigInput, ApproverConfigInput>({
      query: (body) => ({
        url: '/api/approvers',
        method: 'PUT',
        body,
      }),
      invalidatesTags: ['Approvers'],
    }),
    getAiStatus: builder.query<AIStatusResponse, void>({
      query: () => '/api/ai/status',
      providesTags: ['AiStatus'],
    }),
    testAiConnectivity: builder.mutation<AITestResponse, void>({
      query: () => ({
        url: '/api/ai/test',
        method: 'POST',
      }),
    }),
    draftRuleWithAi: builder.mutation<AIDraftResponse, AIDraftRequest>({
      query: (body) => ({
        url: '/api/ai/draft-rule',
        method: 'POST',
        body,
      }),
    }),
  }),
});

export const {
  useGetHealthQuery,
  useGetMetaQuery,
  useGetFieldsQuery,
  useSaveFieldMutation,
  useDeactivateFieldMutation,
  useGetRulesQuery,
  useSaveRuleMutation,
  useDisableRuleMutation,
  useValidateSubmissionMutation,
  useGetSubmissionsQuery,
  useCreateSubmissionMutation,
  useApproveSubmissionMutation,
  useRejectSubmissionMutation,
  useGetApprovalPoliciesQuery,
  useSaveApprovalPolicyMutation,
  useDeleteApprovalPolicyMutation,
  useGetApproversQuery,
  useUpdateApproversMutation,
  useGetAiStatusQuery,
  useTestAiConnectivityMutation,
  useDraftRuleWithAiMutation,
} = ruleflowApi;
