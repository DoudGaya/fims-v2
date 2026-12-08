import { webReportingRole } from './reporting/web-access';
import { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import GoogleProvider from 'next-auth/providers/google';
import bcrypt from 'bcryptjs';
import prisma from './prisma';
import ProductionLogger from './productionLogger';
import { getUserPermissions } from './permissions';
import { logSSOAttempt } from './sso/ssoAuditLog';
import { recordAudit } from './audit';
import { authorizeCredentials } from './credential-auth';
import { createHmac } from 'node:crypto';

export const authOptions: NextAuthOptions = {
  providers: [
    // Google OAuth Provider (SSO)
    ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET ? [GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      allowDangerousEmailAccountLinking: false,
    })] : []),
    
    // Credentials Provider (Existing)
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' }
      },
      async authorize(credentials) {
        return authorizeCredentials(credentials, {
          findAccount: (email) => prisma.user.findFirst({
            where: { email: { equals: email, mode: 'insensitive' } },
            select: {
              id: true, email: true, password: true, displayName: true, role: true, isActive: true,
              userRoles: { include: { role: { select: { id: true, name: true, permissions: true } } } },
            },
          }),
          verifyPassword: (password, hash) => bcrypt.compare(password, hash),
          getPermissions: (id) => getUserPermissions(id, { throwOnError: true }),
          logFailure: (error) => ProductionLogger.error('Credentials service unavailable', error),
          auditAttempt: (id,outcome,email) => recordAudit(id,'LOGIN_FAILED','users',{outcome,identityFingerprint:process.env.NEXTAUTH_SECRET?createHmac('sha256',process.env.NEXTAUTH_SECRET).update(email).digest('hex'):null}),
        });
      }
    })
  ],
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  callbacks: {
    async jwt({ token, user, account }) {
      // Initial sign in
      if (user) {
        token.id = user.id;
        token.role = (user as any).role;
        token.permissions = (user as any).permissions;
        token.roles = (user as any).roles;
      }
      
      // Handle SSO sign in
      if (account && account.provider === 'google' && token.email) {
        try {
          const dbUser = await prisma.user.findUnique({
            where: { email: token.email },
            include: {
              userRoles: {
                include: {
                  role: {
                    select: {
                      id: true,
                      name: true,
                      permissions: true,
                      isSystem: true
                    }
                  }
                }
              }
            }
          });

          if (dbUser) {
            token.id = dbUser.id;
            token.role = dbUser.role;
            token.roles = dbUser.userRoles.map(ur => ({
              id: ur.role.id,
              name: ur.role.name,
              permissions: ur.role.permissions
            }));
            token.permissions = await getUserPermissions(dbUser.id);
          }

          // Log successful SSO
          await logSSOAttempt(
            token.email, 
            'google', 
            'success', 
            null, 
            { accountId: account.providerAccountId },
            null, // IP address not easily available here without request context
            null
          );
        } catch (err: any) {
          ProductionLogger.error('Failed to hydrate Google SSO user in JWT:', err?.message || err);
        }
      }

      // Resolve account status and role from the database so old admin JWTs do not retain privileges.
      if(token.id){
        try{
          const current=await prisma.user.findUnique({where:{id:String(token.id)},select:{role:true,isActive:true,userRoles:{select:{role:{select:{id:true,name:true,permissions:true}}}}}});
          token.accountInactive=!current||!current.isActive;
          token.authorizationUnavailable=false;
          if(current?.isActive){
            if(user||token.accountRole!==current.role||typeof token.accessCheckedAt!=='number'||Date.now()-token.accessCheckedAt>30000){
              token.permissions=await getUserPermissions(String(token.id),{throwOnError:true});
              token.accessCheckedAt=Date.now();
            }
            token.roles=current.userRoles.map(r=>r.role);
            token.accountRole=current.role;
            token.role=webReportingRole(current.role,Array.isArray(token.permissions)?token.permissions as string[]:[]);
          }else{token.permissions=[];token.role='inactive';}
        }catch{token.authorizationUnavailable=true;token.permissions=[];ProductionLogger.error('Session authorization unavailable');}
      }
      
      return token;
    },
    async session({ session, token }) {
      if(token.accountInactive||token.authorizationUnavailable)return {...session,user:undefined};
      if (session.user) {
        (session.user as any).id = token.id;
        (session.user as any).role = token.role;
        (session.user as any).permissions = token.permissions;
        (session.user as any).roles = token.roles;
      }
      return session;
    },
    async signIn({ user, account, profile }) {
      // Custom logic for SSO sign in
      if (account?.provider === 'google') {
        if (!user.email) return '/auth/signin?error=callback';
        
        try {
          // Check if user exists
          const existingUser = await prisma.user.findUnique({
            where: { email: user.email }
          });
          
          if (!existingUser) {
            await logSSOAttempt(user.email, 'google', 'user_not_found', 'User does not exist');
            return '/auth/signin?error=user_not_found';
          }
          
          if (existingUser.isActive === false) {
            await logSSOAttempt(user.email, 'google', 'error', 'Account inactive');
            return '/auth/signin?error=account_inactive';
          }

          if (webReportingRole(existingUser.role,await getUserPermissions(existingUser.id)) === 'agent') {
            await logSSOAttempt(user.email, 'google', 'error', 'Agent attempted web login');
            return '/auth/signin?error=agent_mobile_only';
          }

          // Check if user has permissions
          const permissions = await getUserPermissions(existingUser.id);
          if (!permissions || permissions.length === 0) {
            await logSSOAttempt(user.email, 'google', 'error', 'No permissions assigned');
            return '/auth/signin?error=no_permissions';
          }
          
          // Update SSO fields
          await prisma.user.update({
            where: { id: existingUser.id },
            data: {
              ssoProvider: 'google',
              ssoProviderId: account.providerAccountId,
              ssoEmail: user.email,
              lastSSOLogin: new Date(),
              isSSOEnabled: true // Enable SSO for this user
            }
          });
          
          return true;
        } catch (error) {
          console.error('SSO Sign in error:', error);
          return '/auth/signin?error=callback';
        }
      }
      return true;
    },
    async redirect({ url, baseUrl }) {
      // Use NEXTAUTH_URL if set, otherwise use baseUrl from request
      const validBaseUrl = process.env.NEXTAUTH_URL || baseUrl;
      
      // Allows relative callback URLs
      if (url.startsWith('/')) return `${validBaseUrl}${url}`;
      // Allows callback URLs on the same origin
      else if (new URL(url).origin === validBaseUrl) return url;
      return `${validBaseUrl}/dashboard`;
    },
  },
  events: {
    async signIn({user,account}) {
      try { const known=user.email?await prisma.user.findUnique({where:{email:user.email},select:{id:true}}):null; if(known)await recordAudit(known.id,'LOGIN','users',{provider:account?.provider||'credentials'}); } catch { ProductionLogger.error('Login audit unavailable'); }
    },
  },
  pages: {
    signIn: '/auth/signin',
    error: '/auth/error',
  },
  secret: process.env.NEXTAUTH_SECRET,
  debug: process.env.NODE_ENV === 'development',
};
