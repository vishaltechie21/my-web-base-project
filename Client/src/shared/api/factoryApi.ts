import type {
  DocumentKindKey,
  FactoryBoard,
  FactoryDocument,
  FactoryDocumentPage,
  FactoryLedger,
  FactoryMaster,
  FactoryPage,
  FactoryQuery,
  FactorySetup,
  FactoryStockPage,
  ImportResult,
  MasterKindKey,
  OpenWages,
  PartyType,
  PlaceStockRow,
} from '@factory/factoryTypes';
import { createApiClient, toQueryString } from './apiClient';

const { request, send } = createApiClient('factory');

/** One set of calls for every list and paper: the kind is part of the address. */
export const factoryApi = {
  setup: () => request<FactorySetup>('/setup'),
  saveSettings: (body: object) => send<FactorySetup>('PUT', '/settings', body),
  /** A supplier or a customer. Both are kept in Accounts. */
  createParty: (type: PartyType, body: { name: string }) => send<{ id: string; name: string }>('POST', `/${type}s`, body),

  board: () => request<FactoryBoard>('/board'),
  stock: (query: FactoryQuery) => request<FactoryStockPage>(`/stock${toQueryString(query)}`),
  stockLedger: (id: string, query: FactoryQuery) => request<FactoryLedger>(`/stock/${id}${toQueryString(query)}`),
  placeStock: (placeId: string) => request<PlaceStockRow[]>(`/stock/place/${placeId}`),

  masters: (kind: MasterKindKey, query: FactoryQuery) =>
    request<FactoryPage<FactoryMaster>>(`/masters/${kind}${toQueryString(query)}`),
  saveMaster: (kind: MasterKindKey, id: string | null, body: object) =>
    id ? send<FactoryMaster>('PUT', `/masters/${kind}/${id}`, body) : send<FactoryMaster>('POST', `/masters/${kind}`, body),
  importMaterials: (body: object) => send<ImportResult>('POST', '/masters/material/import', body),

  /** Wages that are not closed yet, up to a day. */
  wages: (query: FactoryQuery) => request<OpenWages>(`/wages${toQueryString(query)}`),

  documents: (kind: DocumentKindKey, query: FactoryQuery) =>
    request<FactoryDocumentPage>(`/documents/${kind}${toQueryString(query)}`),
  document: (kind: DocumentKindKey, id: string) => request<FactoryDocument>(`/documents/${kind}/${id}`),
  createDocument: (kind: DocumentKindKey, body: object) => send<FactoryDocument>('POST', `/documents/${kind}`, body),
  updateDocument: (kind: DocumentKindKey, id: string, body: object) =>
    send<FactoryDocument>('PUT', `/documents/${kind}/${id}`, body),
  cancelDocument: (kind: DocumentKindKey, id: string, reason: string) =>
    send<FactoryDocument>('POST', `/documents/${kind}/${id}/cancel`, { reason }),
};
