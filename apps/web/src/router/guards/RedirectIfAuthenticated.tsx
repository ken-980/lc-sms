import { Navigate, Outlet } from "react-router";
// import { useAuth } from "@/hooks/useAuth"; // Replace with your auth hook/store

export const RedirectIfAuthenticated = () => {
  // Replace this line with your actual auth check from RequireAuth
  const isAuthenticated = Boolean(localStorage.getItem("token"));

  if (isAuthenticated) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  return <Outlet />;
};
