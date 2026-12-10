export const canEnter = (path, user) =>
  path !== "/admin" || user?.role === "admin";
