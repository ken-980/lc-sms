import { Navigate, Outlet } from "react-router";

export function RequireDepartmentAuth() {
  // Replace with your actual auth state store (e.g., Zustand, React Context)
  const isAuthenticated = true; // Temporary mock check
  const userRole = "DEPARTMENT_STAFF"; // Temporary mock role

  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return <Outlet context={{ userRole }} />;
}
