/** Authenticated administrative user returned by the API. */
export type SessionUser = {
  id: string;
  fullName: string;
  roles: string[];
};
