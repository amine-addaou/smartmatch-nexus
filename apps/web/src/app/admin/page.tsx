'use client'

import { useState, useEffect } from 'react'
import { SectionHeader, SurfaceCard, MetricTile, StatusBadge, EmptyState } from '@/components/ui'

interface AdminStats {
  totalUsers: number
  totalJobs: number
  totalApplications?: number
  totalCompanies?: number
}

interface AdminUserRow {
  id: string
  email: string
  firstName: string | null
  lastName: string | null
  role: string
  status: string
  createdAt: string
}

interface AuditRow {
  id: string
  action: string
  actorUserId?: string | null
  targetEntityType?: string | null
  createdAt: string
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [users, setUsers] = useState<AdminUserRow[]>([])
  const [logs, setLogs] = useState<AuditRow[]>([])
  const [aiHealth, setAiHealth] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [forbidden, setForbidden] = useState(false)

  const loadAdminData = async () => {
    try {
      setLoading(true)
      const [statsRes, usersRes, logsRes, aiRes] = await Promise.all([
        fetch('/api/v1/admin/stats', { credentials: 'include' }),
        fetch('/api/v1/admin/users?limit=25', { credentials: 'include' }),
        fetch('/api/v1/admin/audit-logs?limit=20', { credentials: 'include' }),
        fetch('/api/v1/ai/health', { credentials: 'include' }),
      ])

      if (statsRes.status === 401 || statsRes.status === 403) {
        setForbidden(true)
        return
      }

      if (statsRes.ok) {
        const s = await statsRes.json()
        setStats(s.data || null)
      }
      if (usersRes.ok) {
        const u = await usersRes.json()
        setUsers(Array.isArray(u.data) ? u.data : [])
      }
      if (logsRes.ok) {
        const l = await logsRes.json()
        setLogs(Array.isArray(l.data) ? l.data : [])
      }
      if (aiRes.ok) {
        const a = await aiRes.json()
        setAiHealth(a.data || null)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAdminData()
  }, [])

  const toggleUserStatus = async (id: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'suspended' ? 'active' : 'suspended'
    const res = await fetch(`/api/v1/admin/users/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ status: nextStatus }),
    })
    if (res.ok) {
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, status: nextStatus } : u)))
    }
  }

  return (
    <div style={{ maxWidth: '1220px', margin: '0 auto', padding: '44px 24px 80px' }}>
      <SectionHeader
        badge="CONSOLE PLATEFORME"
        badgeTone="amber"
        title="Administration & Observabilité"
        subtitle="Supervision des utilisateurs, journaux d’audit de sécurité et santé en direct des fournisseurs IA gratuits."
      />

      {loading ? (
        <SurfaceCard>
          <p style={{ margin: 0, color: 'var(--text-secondary)' }}>Vérification des droits administrateur...</p>
        </SurfaceCard>
      ) : forbidden ? (
        <EmptyState
          title="Accès réservé aux administrateurs plateforme"
          description="Connectez-vous avec un compte disposant du rôle platform_admin pour accéder à la console."
          actionHref="/"
          actionLabel="Retour à l'accueil"
        />
      ) : (
        <div style={{ display: 'grid', gap: '28px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
            <MetricTile label="Utilisateurs" value={stats?.totalUsers ?? 0} accentColor="var(--cyan)" />
            <MetricTile label="Offres d'emploi" value={stats?.totalJobs ?? 0} accentColor="var(--violet)" />
            <MetricTile label="Candidatures" value={stats?.totalApplications ?? 0} accentColor="#34D399" />
            <MetricTile label="Cache IA Hits" value={aiHealth?.metrics?.cacheHits ?? 0} accentColor="#FBBF24" />
          </div>

          {aiHealth?.providers && (
            <SurfaceCard>
              <h2 style={{ margin: '0 0 14px', fontSize: '1.15rem', fontWeight: 800 }}>
                Santé des fournisseurs IA &amp; Quotas gratuits
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                {aiHealth.providers.map((p: any) => (
                  <div
                    key={p.name}
                    style={{
                      padding: '14px',
                      borderRadius: '12px',
                      background: 'var(--bg-tertiary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <strong style={{ textTransform: 'capitalize' }}>{p.name}</strong>
                      <StatusBadge tone={p.configured ? 'emerald' : 'neutral'}>
                        {p.configured ? 'Actif' : 'Non configuré'}
                      </StatusBadge>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Modèle : {p.model}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                      Requêtes jour : {p.quota?.dailyRequestsUsed ?? 0} / {p.quota?.dailyRequestsLimit ?? '∞'}
                    </div>
                  </div>
                ))}
              </div>
            </SurfaceCard>
          )}

          <SurfaceCard>
            <h2 style={{ margin: '0 0 14px', fontSize: '1.15rem', fontWeight: 800 }}>
              Utilisateurs récents
            </h2>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-default)', color: 'var(--text-secondary)' }}>
                    <th style={{ padding: '10px 8px' }}>Utilisateur</th>
                    <th style={{ padding: '10px 8px' }}>Rôle</th>
                    <th style={{ padding: '10px 8px' }}>Statut</th>
                    <th style={{ padding: '10px 8px' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '10px 8px' }}>
                        <div style={{ fontWeight: 700 }}>{u.firstName || ''} {u.lastName || ''}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{u.email}</div>
                      </td>
                      <td style={{ padding: '10px 8px' }}><StatusBadge tone="violet">{u.role}</StatusBadge></td>
                      <td style={{ padding: '10px 8px' }}>
                        <StatusBadge tone={u.status === 'suspended' ? 'danger' : 'emerald'}>{u.status}</StatusBadge>
                      </td>
                      <td style={{ padding: '10px 8px' }}>
                        <button
                          type="button"
                          onClick={() => toggleUserStatus(u.id, u.status)}
                          className="btn btn-secondary"
                          style={{ padding: '5px 10px', fontSize: '0.75rem' }}
                        >
                          {u.status === 'suspended' ? 'Réactiver' : 'Suspendre'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SurfaceCard>

          <SurfaceCard>
            <h2 style={{ margin: '0 0 14px', fontSize: '1.15rem', fontWeight: 800 }}>
              Journal d&apos;audit sécurité récent
            </h2>
            {logs.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.88rem' }}>Aucun événement d’audit enregistré.</p>
            ) : (
              <div style={{ display: 'grid', gap: '8px' }}>
                {logs.map((log) => (
                  <div
                    key={log.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: 'var(--bg-tertiary)',
                      fontSize: '0.82rem',
                      gap: '12px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span><strong>{log.action}</strong> {log.targetEntityType ? `(${log.targetEntityType})` : ''}</span>
                    <span style={{ color: 'var(--text-muted)' }}>{new Date(log.createdAt).toLocaleString('fr-FR')}</span>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>
      )}
    </div>
  )
}
