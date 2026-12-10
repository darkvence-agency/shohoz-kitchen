import { baseApi } from './baseApi';

/** A phone number or IP address that may not order on the website (Backend: /api/blocklist). */
export interface IBlocked {
    _id: string;
    kind: 'phone' | 'ip';
    value: string;
    reason: string;
    orderId: string;
    createdByName: string;
    createdAt: string;
}

export const blocklistApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        getBlocklist: builder.query<{ data?: IBlocked[]; meta?: { total: number; totalPages: number } }, { kind?: string; search?: string; page?: number }>({
            query: (params) => ({ url: '/blocklist', method: 'GET', params }),
            providesTags: ['Blocklist'],
        }),
        addBlocked: builder.mutation<{ data?: IBlocked }, { kind: 'phone' | 'ip'; value: string; reason?: string }>({
            query: (body) => ({ url: '/blocklist', method: 'POST', body }),
            invalidatesTags: ['Blocklist'],
        }),
        removeBlocked: builder.mutation<{ data?: IBlocked }, string>({
            query: (id) => ({ url: `/blocklist/${id}`, method: 'DELETE' }),
            invalidatesTags: ['Blocklist'],
        }),
        // From an order page: its phone and/or the IP it was placed from.
        blockFromOrder: builder.mutation<{ message?: string; data?: { added: string[]; skipped: string[] } }, { orderId: string; phone: boolean; ip: boolean; reason?: string }>({
            query: ({ orderId, ...body }) => ({ url: `/blocklist/from-order/${orderId}`, method: 'POST', body }),
            invalidatesTags: ['Blocklist'],
        }),
    }),
});

export const {
    useGetBlocklistQuery,
    useAddBlockedMutation,
    useRemoveBlockedMutation,
    useBlockFromOrderMutation,
} = blocklistApi;
