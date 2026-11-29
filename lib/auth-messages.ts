export const credentialErrorMessages: Record<string, string> = {
  CredentialsSignin: 'Invalid email or password. Please check your details and try again.',
  AuthServiceUnavailable: 'Sign-in is temporarily unavailable because we could not reach the account service. Please try again shortly.',
  AccountInactive: 'Your account has been deactivated. Please contact the administrator.',
  AgentMobileOnly: 'Field agents must use the CCSA mobile application. Web dashboard access is restricted.',
};

export function credentialErrorMessage(code?: string) {
  return code && credentialErrorMessages[code] || 'Unable to complete sign-in. Please try again.';
}
