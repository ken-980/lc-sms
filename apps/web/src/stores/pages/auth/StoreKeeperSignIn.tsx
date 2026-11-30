import { StaffSignInForm } from "@/components/auth/StaffSignInForm";
import { AuthCard } from "@/components/auth/AuthCard";
import { STAFF_AUTH_TABS } from "@/shared/constants/authTabs";

export const StoreKeeperSignIn = () => {
  return (
    <AuthCard description="Store Portal" tabs={STAFF_AUTH_TABS}>
      <StaffSignInForm role="storekeeper" />
    </AuthCard>
  );
};
