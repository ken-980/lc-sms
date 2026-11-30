import { StaffSignInForm } from "@/components/auth/StaffSignInForm";

import { STAFF_AUTH_TABS } from "@/shared/constants/authTabs";
import { AuthCard } from "@/components/auth/AuthCard";

export const DepartmentSignIn = () => {
  return (
    <AuthCard description="Department Portal" tabs={STAFF_AUTH_TABS}>
      <StaffSignInForm role="department" />
    </AuthCard>
  );
};
