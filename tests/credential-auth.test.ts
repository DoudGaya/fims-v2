import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { authorizeCredentials, CredentialAuthError } from '../lib/credential-auth';
import { credentialErrorMessage } from '../lib/auth-messages';

async function main() {
  const password = 'A test password with spaces ';
  const account = { id: 'test-admin', email: 'admin@example.invalid', displayName: 'Test admin', password: await bcrypt.hash(password, 4), role: 'admin', isActive: true, userRoles: [{ role: { id: 'admin', name: 'Admin', permissions: ['dashboard.view'] } }] };
  let receivedEmail = '';
  let permissionReads = 0;
  const dependencies = {
    findAccount: async (email: string) => { receivedEmail = email; return account; },
    verifyPassword: (plain: string, hash: string) => bcrypt.compare(plain, hash),
    getPermissions: async () => { permissionReads++; return ['dashboard.view']; },
    logFailure: () => {},
  };
  assert.equal(await authorizeCredentials(undefined, dependencies), null);
  const user = await authorizeCredentials({ email: '  ADMIN@EXAMPLE.INVALID  ', password }, dependencies);
  assert.equal(receivedEmail, 'admin@example.invalid');
  assert.equal(user?.id, account.id);
  assert.deepEqual(user?.permissions, ['dashboard.view']);
  assert.equal(permissionReads, 1);
  assert.equal(await authorizeCredentials({ email: account.email, password: 'incorrect' }, dependencies), null);
  assert.equal(await authorizeCredentials({ email: account.email, password }, { ...dependencies, findAccount: async () => null }), null);
  for (const failedDependency of ['findAccount', 'getPermissions'] as const) {
    await assert.rejects(authorizeCredentials({ email: account.email, password }, {
      ...dependencies, [failedDependency]: async () => { throw new Error('Database connection failed: sensitive internal detail'); },
    }), (error: unknown) => error instanceof CredentialAuthError && error.message === 'AuthServiceUnavailable');
  }
  await assert.rejects(authorizeCredentials({ email: account.email, password }, { ...dependencies, findAccount: async () => ({ ...account, isActive: false }) }), /AccountInactive/);
  await assert.rejects(authorizeCredentials({ email: account.email, password }, { ...dependencies, findAccount: async () => ({ ...account, role: 'agent' }) }), /AgentMobileOnly/);
  assert.equal((await authorizeCredentials({email:account.email,password},{...dependencies,findAccount:async()=>({...account,role:'agent'}),getPermissions:async()=>['reports.access','reports.export']}))?.role,'report_analyst');
  let audited='';await authorizeCredentials({email:account.email,password:'incorrect'},{...dependencies,auditAttempt:async(id,outcome)=>{audited=id+':'+outcome;}});assert.equal(audited,'test-admin:invalid_credentials');
  assert.equal(await authorizeCredentials({ email: account.email, password: 'incorrect' }, { ...dependencies, findAccount: async () => ({ ...account, isActive: false }) }), null);
  assert.ok(credentialErrorMessage('AuthServiceUnavailable').includes('temporarily unavailable'));
  assert.ok(!credentialErrorMessage('Unknown internal database detail').includes('database detail'));
  console.log('Credentials checks passed: real bcrypt, email normalization, exact passwords, access restrictions and safe service-failure messages.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
