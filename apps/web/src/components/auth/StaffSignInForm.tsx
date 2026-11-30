import { Form, useActionData, useNavigation } from "react-router";
import { Button } from "@/components/ui/button";
import { FormInput } from "@/admin/components/auth/FormInputs";

export interface AuthActionData {
  errors?: {
    identifier?: string;
    password?: string;
    general?: string;
  };
}

export interface StaffSignInFormProps {
  role: "department" | "procurement" | "storekeeper";
}

const ROLE_CONFIG = {
  department: {
    label: "Department Email or ID",
    type: "text",
    placeholder: "dept@company.com or DEPT-01",
    buttonText: "Sign In as Department",
  },
  procurement: {
    label: "Procurement Email or ID",
    type: "text",
    placeholder: "procurement@company.com or PROC-01",
    buttonText: "Sign In as Procurement",
  },
  storekeeper: {
    label: "Storekeeper ID or Email",
    type: "text",
    placeholder: "store@company.com or STR-01",
    buttonText: "Sign In as Storekeeper",
  },
} as const;

export const StaffSignInForm = ({ role }: StaffSignInFormProps) => {
  const actionData = useActionData() as AuthActionData | undefined;
  const navigation = useNavigation();

  const isSubmitting = navigation.state === "submitting";
  const config = ROLE_CONFIG[role];

  return (
    <Form method="post" className="space-y-4">
      {actionData?.errors?.general && (
        <div className="rounded-sm bg-destructive/15 p-3 text-xs font-medium text-destructive">
          {actionData.errors.general}
        </div>
      )}

      <FormInput
        name="identifier"
        label={config.label}
        type={config.type}
        placeholder={config.placeholder}
        autoComplete="username"
        error={actionData?.errors?.identifier}
        disabled={isSubmitting}
        required
      />

      <FormInput
        name="password"
        label="Password"
        type="password"
        placeholder="••••••••"
        autoComplete="current-password"
        error={actionData?.errors?.password}
        disabled={isSubmitting}
        required
      />

      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? "Signing in..." : config.buttonText}
      </Button>
    </Form>
  );
};
