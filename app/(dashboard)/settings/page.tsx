'use client';

import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { ServerIcon, UsersIcon, ShieldCheckIcon, DocumentCheckIcon } from '@heroicons/react/24/outline';

interface Stats {
  users: { total: number; agents: number; recent: number };
  farmers: { total: number };
  farms: { total: number; recent: number };
  certificates: { total: number; recent: number };
  system: { status: string; version: string };
}

export default function SettingsPage() {
  const { data: session } = useSession();
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await fetch('/api/settings/stats');
        if (res.ok) {
          const data = await res.json();
          setStats(data);
        }
      } catch (error) {
        console.error('Failed to fetch stats', error);
      } finally {
        setLoading(false);
      }
    };

    if (session) {
      fetchStats();
    }
  }, [session]);

  const settingsLinks = [
    {
      name: 'Role Management',
      description: 'Manage system roles and permissions',
      href: '/settings/roles',
      icon: ShieldCheckIcon,
      color: 'bg-purple-500'
    },
    {
      name: 'System Logs',
      description: 'View system activity and audit logs',
      href: '/settings/logs',
      icon: DocumentCheckIcon,
      color: 'bg-blue-500'
    }
  ];

  return (
    <div className="space-y-6">
      <div className="workspace-page-header">
        <h1 className="text-2xl font-bold text-foreground dark:text-foreground">Settings & System</h1>
        <p className="mt-1 text-sm text-muted-foreground dark:text-muted-foreground">
          System configuration and overview.
        </p>
      </div>

      {/* System Status Cards */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <div className="bg-card dark:bg-card overflow-hidden shadow-none rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <ServerIcon className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-muted-foreground dark:text-muted-foreground truncate">System Status</dt>
                  <dd>
                    <div className="text-lg font-medium text-foreground dark:text-gray-100">
                      {loading ? '...' : stats?.system.status === 'healthy' ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-status-success-soft text-status-success dark:bg-green-900/20 dark:text-green-300">
                          Healthy
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-status-danger-soft text-status-danger dark:bg-red-900/20 dark:text-red-300">
                          Issues Detected
                        </span>
                      )}
                    </div>
                  </dd>
                </dl>
              </div>
            </div>
          </div>
          <div className="bg-muted dark:bg-card px-5 py-3">
            <div className="text-sm">
              <span className="text-muted-foreground dark:text-muted-foreground">Version: {stats?.system.version}</span>
            </div>
          </div>
        </div>

        <div className="bg-card dark:bg-card overflow-hidden shadow-none rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <UsersIcon className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-muted-foreground dark:text-muted-foreground truncate">Total Users</dt>
                  <dd>
                    <div className="text-lg font-medium text-foreground dark:text-gray-100">
                      {loading ? '...' : stats?.users.total}
                    </div>
                  </dd>
                </dl>
              </div>
            </div>
          </div>
          <div className="bg-muted dark:bg-card px-5 py-3">
            <div className="text-sm">
              <span className="text-status-success font-medium">+{stats?.users.recent}</span>
              <span className="text-muted-foreground dark:text-muted-foreground"> new this week</span>
            </div>
          </div>
        </div>
      </div>

      {/* Settings Navigation */}
      <h2 className="text-lg font-medium text-foreground dark:text-gray-100 mt-8">Configuration</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {settingsLinks.map((link) => (
          <Link
            key={link.name}
            href={link.href}
            className="relative rounded-lg border border-border dark:border-border bg-card dark:bg-card px-6 py-5 shadow-none flex items-center space-x-3 hover:border-gray-400 dark:hover:border-gray-500 focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-green-500"
          >
            <div className={`flex-shrink-0 h-10 w-10 rounded-full flex items-center justify-center ${link.color}`}>
              <link.icon className="h-6 w-6 text-white" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <span className="absolute inset-0" aria-hidden="true" />
              <p className="text-sm font-medium text-foreground dark:text-gray-100">{link.name}</p>
              <p className="text-sm text-muted-foreground dark:text-muted-foreground truncate">{link.description}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
