import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormInput } from "./FormInputs";

export interface AdminSignInFormProps {
  role: "super-admin" | "sys-admin";
  isLoading?: boolean;
  errors?: {
    identifier?: string;
    password?: string;
    general?: string;
  };
  /** Optional: if omitted, the form submits natively to the parent React Router <Form> */
  onSubmit?: (credentials: { identifier: string; password: string }) => void;
}

export const AdminSignInForm = ({
  role,
  isLoading = false,
  errors,
}: AdminSignInFormProps) => {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  const isSuperAdmin = role === "super-admin";

  return (
    <>
      {errors?.general && (
        <div className="rounded-sm bg-destructive/15 p-3 text-xs font-medium text-destructive">
          {errors.general}
        </div>
      )}

      <FormInput
        name="identifier" // Required for React Router formData parsing
        label={isSuperAdmin ? "Super Admin Email" : "System Admin ID or Email"}
        type={isSuperAdmin ? "email" : "text"}
        placeholder={
          isSuperAdmin
            ? "superadmin@company.com"
            : "SYS-001 or sysadmin@company.com"
        }
        autoComplete="username"
        value={identifier}
        onChange={(e) => setIdentifier(e.target.value)}
        error={errors?.identifier}
        disabled={isLoading}
        required
      />

      <FormInput
        name="password" // Required for React Router formData parsing
        label="Password"
        type="password"
        placeholder="••••••••"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={errors?.password}
        disabled={isLoading}
        required
      />

      <Button type="submit" className="w-full" disabled={isLoading}>
        {isLoading
          ? "Signing in..."
          : isSuperAdmin
            ? "Sign In as Super Admin"
            : "Sign In as Sys Admin"}
      </Button>
    </>
  );
};
