/**
 * @file DepartmentCreatePage.tsx
 * @description Route wrapper for CreateDepartmentForm that navigates to the new department detail page.
 */
import { ArrowLeft } from "lucide-react";
import { Link, useNavigate } from "react-router";
// import { CreateDepartmentForm } from "../../components/departments/CreateDepartmentForm";
import { CreateDepartmentForm } from "@/admin/components/department/CreateDepartmentForm";
import type { DepartmentDetail } from "../../types/department.types";

/**
 * Renders `/admin/departments/new`.
 */
export function DepartmentCreatePage() {
  const navigate = useNavigate();

  const handleCreated = (department: DepartmentDetail) => {
    void navigate(`/admin/departments/${encodeURIComponent(department.id)}`, {
      replace: true,
    });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <Link
        to="/admin/departments"
        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
        Back to Departments
      </Link>

      <CreateDepartmentForm onCreated={handleCreated} />
    </div>
  );
}
