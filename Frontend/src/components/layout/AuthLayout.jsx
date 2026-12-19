/**
 * Layout for authentication pages (login, signup).
 * Children handle their own split-screen layout. The page scrolls
 * normally so short viewports never clip the form.
 */
const AuthLayout = ({ children }) => {
  return <div className="min-h-dvh font-sans">{children}</div>;
};
export default AuthLayout;
