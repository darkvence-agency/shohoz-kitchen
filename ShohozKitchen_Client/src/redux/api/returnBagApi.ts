import { baseApi } from './baseApi';

/** One parcel scanned into a return bag (a snapshot taken at the scan). */
export interface IReturnBagItem {
    _id: string;
    order: string;
    orderId: string;
    packageId: string;
    code: string;
    consignmentId: string;
    trackingNumber: string;
    customerName: string;
    phone: string;
    total: number;
    items: string;
    prevStatus: string;
    courierStatus: string;
    restocked: boolean;
    scannedByName: string;
    scannedAt: string;
}

export interface IReturnBag {
    _id: string;
    bagNo: string;
    status: 'open' | 'closed';
    note: string;
    items: IReturnBagItem[];
    createdByName: string;
    closedByName: string;
    closedAt: string | null;
    createdAt: string;
}

/** A bag in the list: its parcels are counted, not sent. */
export type IReturnBagRow = Omit<IReturnBag, 'items'> & { itemCount: number; totalValue: number };

/**
 * Return-bag entry: parcels the courier brought back are scanned into a bag, which marks
 * each one returned and puts its goods back in stock (Backend: /api/return-bags).
 */
export const returnBagApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        getReturnBags: builder.query<{ data?: IReturnBagRow[]; meta?: { total: number; totalPages: number } }, { page?: number; limit?: number; status?: string }>({
            query: (params) => ({ url: '/return-bags', method: 'GET', params }),
            providesTags: ['Returns'],
        }),
        getReturnBag: builder.query<{ data?: IReturnBag }, string>({
            query: (id) => ({ url: `/return-bags/${id}`, method: 'GET' }),
            providesTags: ['Returns'],
        }),
        createReturnBag: builder.mutation<{ data?: IReturnBag }, { note?: string }>({
            query: (body) => ({ url: '/return-bags', method: 'POST', body }),
            invalidatesTags: ['Returns'],
        }),
        // A scan changes the order and puts stock back, so orders and products refresh too.
        scanReturnParcel: builder.mutation<{ message?: string; data?: { item: IReturnBagItem; warning: string } }, { id: string; code: string }>({
            query: ({ id, code }) => ({ url: `/return-bags/${id}/scan`, method: 'POST', body: { code } }),
            invalidatesTags: ['Returns', 'Orders', 'Products', 'Inventory'],
        }),
        closeReturnBag: builder.mutation<{ data?: IReturnBag }, string>({
            query: (id) => ({ url: `/return-bags/${id}/close`, method: 'PATCH' }),
            invalidatesTags: ['Returns'],
        }),
        reopenReturnBag: builder.mutation<{ data?: IReturnBag }, string>({
            query: (id) => ({ url: `/return-bags/${id}/reopen`, method: 'PATCH' }),
            invalidatesTags: ['Returns'],
        }),

        // Cancel by scan: look the scanned code up first, cancel only after staff confirm.
        lookupCancelScan: builder.mutation<{ data?: ICancelLookup }, string>({
            query: (code) => ({ url: '/return-bags/cancel-lookup', method: 'GET', params: { code } }),
        }),
        cancelByScan: builder.mutation<{ message?: string; data?: { _id: string; orderId: string; status: string } }, string>({
            query: (orderId) => ({ url: '/return-bags/cancel', method: 'POST', body: { orderId } }),
            invalidatesTags: ['Orders', 'Products', 'Inventory'],
        }),
    }),
});

export interface ICancelLookup {
    _id: string;
    orderId: string;
    status: string;
    customer: string;
    phone: string;
    total: number;
    items: { name: string; quantity: number }[];
    cancellable: boolean;
    /** Why it cannot be cancelled here (already sent to the courier, shipped, …). */
    reason: string | null;
}

export const {
    useGetReturnBagsQuery,
    useGetReturnBagQuery,
    useCreateReturnBagMutation,
    useScanReturnParcelMutation,
    useCloseReturnBagMutation,
    useReopenReturnBagMutation,
    useLookupCancelScanMutation,
    useCancelByScanMutation,
} = returnBagApi;
