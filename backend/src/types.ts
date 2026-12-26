export type Role = "owner" | "driver" | "customer";
export type State = "pending" | "active" | "disabled";
export type Env = {
  DB: D1Database;
  AUTH_SECRET: string;
  BUSINESS_NAME: string;
  BUSINESS_UPI: string;
  FCM_ENABLED?: string;
  FCM_SERVICE_ACCOUNT_JSON?: string;
};
export type Principal = {
  id: string;
  name: string;
  mobile: string;
  role: Role;
  state: State;
  sessionId: string;
};
export type AppEnv = { Bindings: Env; Variables: { principal: Principal } };
export const DEFAULT_RATE_PAISE = 4000;
export class ApiError extends Error {
  constructor(public status: 400 | 401 | 403 | 404 | 409 | 429 | 503, public code: string, message: string) {
    super(message);
  }
}
