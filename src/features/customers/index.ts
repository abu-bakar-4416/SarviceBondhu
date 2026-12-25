export {
  CustomersPage,
  type CustomersLiveContext,
  type CustomersPageProps,
  type CustomersRepositoryAdapter,
} from './CustomersPage';
export {
  CustomersApiError,
  createShopCustomer,
  deriveCustomerDisplayCode,
  fetchShopCustomers,
  mapSupabaseCustomerError,
  resolveCustomersErrorMessage,
  toggleShopCustomerStatus,
  type CreateCustomerRpcResult,
  type CustomerApiErrorCode,
} from './services/customersApi';
export { MOCK_CUSTOMERS_DATA } from './data/mockCustomersData';
export { normalizeBdPhone } from './utils/phone';
export type {
  CustomerApplianceRecord,
  CustomerJobStatus,
  CustomerRecord,
  CustomerServiceHistoryRecord,
  CustomerStatus,
  CustomerWarrantyStatus,
  NewCustomerFormValues,
} from './types/customer.types';
