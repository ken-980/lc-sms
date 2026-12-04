export type StoresSessionUser = {
  id: string;
  username: string;
  email: string;
  fullName: string | null;
  profileImageUrl: string | undefined;
  roles: string[];
};
