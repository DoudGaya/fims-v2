export type CredentialErrorCode = 'AuthServiceUnavailable' | 'AccountInactive' | 'AgentMobileOnly';

export class CredentialAuthError extends Error {
  constructor(public readonly code: CredentialErrorCode) { super(code); }
}

interface CredentialAccount {
  id: string;
  email: string | null;
  password: string | null;
  displayName: string | null;
  role: string;
  isActive: boolean | null;
  userRoles: { role: { id: string; name: string; permissions: unknown } }[];
}

interface CredentialDependencies {
  findAccount(email: string): Promise<CredentialAccount | null>;
  verifyPassword(password: string, hash: string): Promise<boolean>;
  getPermissions(id: string): Promise<string[]>;
  logFailure(error: unknown): void;
}

/** A failed registry connection must never be reported as an incorrect password. */
export async function authorizeCredentials(
  credentials: { email?: string; password?: string } | undefined,
  dependencies: CredentialDependencies,
) {
  const email = credentials?.email?.trim().toLowerCase();
  const password = credentials?.password;
  if (!email || !password) return null;
  try {
    const user = await dependencies.findAccount(email);
    if (!user?.password || !await dependencies.verifyPassword(password, user.password)) return null;
    if (user.isActive === false) throw new CredentialAuthError('AccountInactive');
    if (user.role.toLowerCase() === 'agent') throw new CredentialAuthError('AgentMobileOnly');
    const permissions = await dependencies.getPermissions(user.id);
    return {
      id: user.id, email: user.email, name: user.displayName || user.email,
      role: user.role, roles: user.userRoles.map(({ role }) => ({
        id: role.id, name: role.name,
        permissions: Array.isArray(role.permissions) ? role.permissions.filter((value): value is string => typeof value === 'string') : [],
      })), permissions,
    };
  } catch (error) {
    if (error instanceof CredentialAuthError) throw error;
    dependencies.logFailure(error);
    // Only a stable, non-sensitive code is returned through NextAuth's error URL.
    throw new CredentialAuthError('AuthServiceUnavailable');
  }
}
