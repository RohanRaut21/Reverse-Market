/**
 * Returns the JWT signing secret from environment variables.
 * Fails fast rather than falling back to a hardcoded secret.
 */
export const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not configured');
  }
  return secret;
};
