import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SessionProvider } from 'next-auth/react';
import type { Session } from 'next-auth';
import { PermissionProvider, usePermissions } from '../components/PermissionProvider';

function Probe() {
  const {hasPermission, loading} = usePermissions();
  return <span>{loading ? 'loading' : hasPermission('agents.create') ? 'allowed' : 'denied'}</span>;
}

const session = {
  expires: '2099-01-01T00:00:00Z',
  user: {id: 'permission-render-check', email: 'check@example.invalid', role: 'unknown-test-role', permissions: ['agents.create']},
} as Session;
function render(value: Session | null) {
  return renderToStaticMarkup(<SessionProvider session={value}><PermissionProvider><Probe/></PermissionProvider></SessionProvider>);
}

// Server rendering is also the client's initial render: effects have not run.
assert.match(render(session), />allowed</);
assert.match(render({...session, user: {...session.user, permissions: []}}), />denied</);
assert.match(render(null), />denied</);
console.log('Initial permission render passed: authorized users are allowed immediately; missing and anonymous permissions remain denied.');
