// ==============================================================================
// SmartMatch Nexus — Moteur d'Automatisation & Rule Engine Déterministe
// Supporte conditions AND/OR, exécution idempotente, Outbox et notifications réelles.
// ==============================================================================

import { createHash } from 'crypto'
import {
  getDatabase,
  automations,
  automationRuns,
  domainOutboxEvents,
  notifications,
  users,
  type Automation,
  type AutomationConditionGroup,
  type AutomationRuleCondition,
  type AutomationActionStep,
  type AutomationWorkflowGraph,
} from '@smartmatch/database'
import { eq, and, sql } from 'drizzle-orm'
import { logger } from '../lib/logger.js'
import { runStructuredIntelligence } from './nexus-ai.js'
import { sendAutomationNotificationEmail } from './email.js'

const autoLogger = logger.child({ module: 'automation-engine' })

let schemaInitPromise: Promise<void> | null = null

/**
 * Initialise de manière idempotente les tables Automation Hub / Outbox
 * si la base PostgreSQL n'a pas encore reçu la migration SQL.
 */
export async function ensureAutomationSchema(): Promise<void> {
  if (schemaInitPromise) return schemaInitPromise
  schemaInitPromise = (async () => {
    try {
      const db = getDatabase()
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS "automations" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "company_id" uuid REFERENCES "companies"("id") ON DELETE SET NULL,
          "name" varchar(180) NOT NULL,
          "description" text,
          "role_scope" varchar(40) DEFAULT 'candidate' NOT NULL,
          "enabled" boolean DEFAULT true NOT NULL,
          "trigger_type" varchar(80) NOT NULL,
          "conditions" jsonb DEFAULT '{"operator":"AND","rules":[]}'::jsonb NOT NULL,
          "actions" jsonb DEFAULT '[]'::jsonb NOT NULL,
          "workflow_graph" jsonb,
          "run_count" integer DEFAULT 0 NOT NULL,
          "last_run_at" timestamp with time zone,
          "created_at" timestamp with time zone DEFAULT now() NOT NULL,
          "updated_at" timestamp with time zone DEFAULT now() NOT NULL
        );
      `)
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS "automation_runs" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          "automation_id" uuid NOT NULL REFERENCES "automations"("id") ON DELETE CASCADE,
          "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "idempotency_key" varchar(220) NOT NULL,
          "trigger_event" varchar(100) NOT NULL,
          "status" varchar(30) DEFAULT 'queued' NOT NULL,
          "payload" jsonb,
          "logs" jsonb DEFAULT '[]'::jsonb NOT NULL,
          "error" text,
          "duration_ms" integer,
          "started_at" timestamp with time zone,
          "finished_at" timestamp with time zone,
          "created_at" timestamp with time zone DEFAULT now() NOT NULL
        );
      `)
      await db.execute(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS "automation_runs_idempotency_unique_idx"
        ON "automation_runs" ("idempotency_key");
      `)
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS "domain_outbox_events" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          "event_type" varchar(100) NOT NULL,
          "actor_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
          "company_id" uuid REFERENCES "companies"("id") ON DELETE SET NULL,
          "entity_type" varchar(80) NOT NULL,
          "entity_id" uuid,
          "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
          "status" varchar(30) DEFAULT 'pending' NOT NULL,
          "attempts" integer DEFAULT 0 NOT NULL,
          "processed_at" timestamp with time zone,
          "created_at" timestamp with time zone DEFAULT now() NOT NULL
        );
      `)
    } catch (err) {
      schemaInitPromise = null
      autoLogger.warn({ err: (err as Error).message }, 'Auto-bootstrap tables automations différé')
    }
  })()
  return schemaInitPromise
}

export interface DomainEventInput {
  eventType: string
  actorUserId?: string | undefined
  targetUserId?: string | undefined
  companyId?: string | undefined
  entityType: string
  entityId?: string | undefined
  payload: Record<string, unknown>
}

export interface AutomationTemplate {
  key: string
  name: string
  description: string
  roleScope: 'candidate' | 'recruiter'
  triggerType: string
  conditions: AutomationConditionGroup
  actions: AutomationActionStep[]
  workflowGraph: AutomationWorkflowGraph
}

function getNestedValue(obj: Record<string, unknown>, path: string): unknown {
  const parts = path.split('.')
  let cur: unknown = obj
  for (const part of parts) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return undefined
    cur = (cur as Record<string, unknown>)[part]
  }
  return cur
}

export function evaluateRule(rule: AutomationRuleCondition, payload: Record<string, unknown>): boolean {
  const actual = getNestedValue(payload, rule.field)
  const target = rule.value

  switch (rule.op) {
    case 'eq':
      return actual === target || String(actual ?? '').toLowerCase() === String(target).toLowerCase()
    case 'neq':
      return actual !== target && String(actual ?? '').toLowerCase() !== String(target).toLowerCase()
    case 'gte':
      return Number(actual) >= Number(target)
    case 'lte':
      return Number(actual) <= Number(target)
    case 'contains': {
      if (Array.isArray(actual)) {
        return actual.some((item) => String(item).toLowerCase().includes(String(target).toLowerCase()))
      }
      return String(actual ?? '').toLowerCase().includes(String(target).toLowerCase())
    }
    case 'in': {
      const list = Array.isArray(target) ? target.map((v) => String(v).toLowerCase()) : [String(target).toLowerCase()]
      if (Array.isArray(actual)) {
        return actual.some((item) => list.includes(String(item).toLowerCase()))
      }
      return list.includes(String(actual ?? '').toLowerCase())
    }
    default:
      return false
  }
}

export function evaluateConditions(
  group: AutomationConditionGroup | null | undefined,
  payload: Record<string, unknown>
): boolean {
  if (!group || !Array.isArray(group.rules) || group.rules.length === 0) {
    return true
  }
  if (group.operator === 'OR') {
    return group.rules.some((r) => evaluateRule(r, payload))
  }
  return group.rules.every((r) => evaluateRule(r, payload))
}

export function buildDefaultWorkflowGraph(
  triggerType: string,
  conditions: AutomationConditionGroup,
  actions: AutomationActionStep[]
): AutomationWorkflowGraph {
  const nodes: AutomationWorkflowGraph['nodes'] = [
    {
      id: 'trigger-1',
      kind: 'trigger',
      title: `Déclencheur : ${triggerType}`,
      subtitle: 'Événement plateforme temps réel',
      x: 40,
      y: 80,
    },
    {
      id: 'condition-1',
      kind: 'condition',
      title: `Règles (${conditions.operator})`,
      subtitle: `${conditions.rules.length} condition(s) évaluée(s)`,
      x: 310,
      y: 80,
    },
  ]

  const edges: AutomationWorkflowGraph['edges'] = [
    { from: 'trigger-1', to: 'condition-1', label: 'Payload' },
  ]

  actions.forEach((act, idx) => {
    const nodeId = `action-${idx + 1}`
    nodes.push({
      id: nodeId,
      kind: 'action',
      title: act.label || act.type,
      subtitle: act.type,
      x: 590,
      y: 40 + idx * 96,
    })
    edges.push({
      from: idx === 0 ? 'condition-1' : `action-${idx}`,
      to: nodeId,
      label: idx === 0 ? 'Si vrai' : 'Puis',
    })
  })

  return { nodes, edges }
}

export function getAutomationTemplates(role: string): AutomationTemplate[] {
  const candidateTemplates: AutomationTemplate[] = [
    {
      key: 'cand-high-match-alert',
      name: 'Alerte Match Sémantique Élevé (>= 75%)',
      description: 'Notifie immédiatement dès qu’une offre publiée dépasse 75% de compatibilité avec votre profil.',
      roleScope: 'candidate',
      triggerType: 'match_created',
      conditions: {
        operator: 'AND',
        rules: [{ field: 'overallScore', op: 'gte', value: 75 }],
      },
      actions: [
        {
          id: 'act-1',
          type: 'notify_in_app',
          label: 'Notifier dans la boîte d’alertes',
          config: { title: 'Opportunité hautement compatible détectée' },
        },
        {
          id: 'act-2',
          type: 'ai_summary',
          label: 'Synthèse IA des arguments de candidature',
          config: { focus: 'pitch_and_skills' },
        },
      ],
      workflowGraph: buildDefaultWorkflowGraph(
        'match_created',
        { operator: 'AND', rules: [{ field: 'overallScore', op: 'gte', value: 75 }] },
        [
          { id: 'act-1', type: 'notify_in_app', label: 'Alerte In-App', config: {} },
          { id: 'act-2', type: 'ai_summary', label: 'Synthèse IA', config: {} },
        ]
      ),
    },
    {
      key: 'cand-application-followup',
      name: 'Rappel de relance J+5 après candidature',
      description: 'Crée un rappel structuré dans votre espace après l’envoi d’une candidature sans réponse.',
      roleScope: 'candidate',
      triggerType: 'application_submitted',
      conditions: { operator: 'AND', rules: [] },
      actions: [
        {
          id: 'act-follow-1',
          type: 'create_task_reminder',
          label: 'Planifier rappel de suivi J+5',
          config: { daysOffset: 5 },
        },
      ],
      workflowGraph: buildDefaultWorkflowGraph(
        'application_submitted',
        { operator: 'AND', rules: [] },
        [{ id: 'act-follow-1', type: 'create_task_reminder', label: 'Rappel J+5', config: {} }]
      ),
    },
  ]

  const recruiterTemplates: AutomationTemplate[] = [
    {
      key: 'rec-shortlist-kit',
      name: 'Kit d’entretien IA automatique dès Shortlist',
      description: 'Génère une grille d’évaluation et notifie le recruteur lorsqu’un candidat passe en shortlist.',
      roleScope: 'recruiter',
      triggerType: 'application_status_changed',
      conditions: {
        operator: 'AND',
        rules: [{ field: 'status', op: 'eq', value: 'shortlisted' }],
      },
      actions: [
        {
          id: 'rec-act-1',
          type: 'ai_summary',
          label: 'Préparer questions d’entretien sans biais',
          config: { focus: 'recruiter_interview_kit' },
        },
        {
          id: 'rec-act-2',
          type: 'notify_in_app',
          label: 'Notifier l’équipe recrutement',
          config: { title: 'Candidat shortlisté prêt pour entretien' },
        },
      ],
      workflowGraph: buildDefaultWorkflowGraph(
        'application_status_changed',
        { operator: 'AND', rules: [{ field: 'status', op: 'eq', value: 'shortlisted' }] },
        [
          { id: 'rec-act-1', type: 'ai_summary', label: 'Kit Entretien IA', config: {} },
          { id: 'rec-act-2', type: 'notify_in_app', label: 'Alerte Équipe', config: {} },
        ]
      ),
    },
    {
      key: 'rec-new-job-digest',
      name: 'Confirmation publication & suivi pipeline',
      description: 'Confirme la mise en ligne de l’offre et crée un point de contrôle candidatures.',
      roleScope: 'recruiter',
      triggerType: 'job_published',
      conditions: { operator: 'AND', rules: [] },
      actions: [
        {
          id: 'rec-pub-1',
          type: 'notify_in_app',
          label: 'Confirmation de diffusion',
          config: { title: 'Offre publiée & indexée pour le matching' },
        },
      ],
      workflowGraph: buildDefaultWorkflowGraph(
        'job_published',
        { operator: 'AND', rules: [] },
        [{ id: 'rec-pub-1', type: 'notify_in_app', label: 'Notification publication', config: {} }]
      ),
    },
  ]

  if (role === 'recruiter' || role === 'company_admin') {
    return [...recruiterTemplates, ...candidateTemplates]
  }
  return [...candidateTemplates, ...recruiterTemplates]
}

/**
 * Exécute une automatisation donnée sur un événement avec garantie d'idempotence.
 */
export async function executeAutomation(
  automation: Automation,
  triggerEvent: string,
  payload: Record<string, unknown>,
  explicitIdempotencyKey?: string
) {
  const db = getDatabase()
  const startedAt = new Date()
  const t0 = Date.now()
  const logs: string[] = []

  const idempotencyKey =
    explicitIdempotencyKey ||
    createHash('sha256')
      .update(`${automation.id}:${triggerEvent}:${JSON.stringify(payload)}`)
      .digest('hex')

  // Vérification d'idempotence
  const [existingRun] = await db
    .select()
    .from(automationRuns)
    .where(eq(automationRuns.idempotencyKey, idempotencyKey))
    .limit(1)

  if (existingRun) {
    return { skippedDuplicate: true, run: existingRun }
  }

  const matched = evaluateConditions(automation.conditions, payload)
  logs.push(
    matched
      ? `Conditions (${automation.conditions?.operator || 'AND'}) validées (${automation.conditions?.rules?.length || 0} règle(s)).`
      : `Conditions non remplies : exécution ignorée.`
  )

  if (!matched) {
    const [skippedRun] = await db
      .insert(automationRuns)
      .values({
        automationId: automation.id,
        userId: automation.userId,
        idempotencyKey,
        triggerEvent,
        status: 'skipped',
        payload,
        logs,
        durationMs: Date.now() - t0,
        startedAt,
        finishedAt: new Date(),
      })
      .returning()
    return { skippedDuplicate: false, run: skippedRun }
  }

  let runStatus: 'completed' | 'failed' = 'completed'
  let errorMsg: string | null = null

  try {
    for (const step of automation.actions || []) {
      logs.push(`Exécution étape "${step.label || step.type}" (${step.type})...`)

      if (step.type === 'notify_in_app' || step.type === 'create_task_reminder') {
        const title = String(step.config?.['title'] || step.label || `Automatisation : ${automation.name}`)
        const detail =
          step.type === 'create_task_reminder'
            ? `Rappel programmé suite à ${triggerEvent} (${JSON.stringify(payload).slice(0, 160)})`
            : `Déclenché par ${triggerEvent} sur "${automation.name}".`

        await db.insert(notifications).values({
          userId: automation.userId,
          type: 'system',
          title: title.slice(0, 200),
          body: detail,
          channel: 'in_app',
          relatedEntityType: 'automation',
          relatedEntityId: automation.id,
          data: { automationId: automation.id, triggerEvent },
        })
        logs.push('Notification in-app créée en base PostgreSQL.')
      } else if (step.type === 'ai_summary') {
        const aiResult = await runStructuredIntelligence<{ summary: string }>({
          taskType: 'automation_summary',
          purpose: 'Résumé d’exécution automatique SmartMatch Nexus',
          scope: {
            userId: automation.userId,
            role: automation.roleScope === 'recruiter' ? 'recruiter' : 'candidate',
            companyId: automation.companyId ?? undefined,
          },
          prompt: `Génère un objet JSON { "summary": "..." } synthétisant en 2 phrases concrètes l'action recommandée pour cet événement "${triggerEvent}".`,
          contextData: payload,
          maxTokens: 300,
        })

        const summaryText =
          aiResult?.data?.summary ||
          aiResult?.rawText?.slice(0, 300) ||
          `Synthèse automatique générée pour ${triggerEvent}.`

        await db.insert(notifications).values({
          userId: automation.userId,
          type: 'system',
          title: `Nexus AI · ${automation.name}`.slice(0, 200),
          body: summaryText,
          channel: 'in_app',
          relatedEntityType: 'automation',
          relatedEntityId: automation.id,
          data: { automationId: automation.id, provider: aiResult?.provider || 'deterministic' },
        })
        logs.push(`Synthèse IA enregistrée (${aiResult?.provider || 'fallback'}).`)
      } else if (step.type === 'send_email') {
        const [owner] = await db
          .select({ email: users.email, firstName: users.firstName })
          .from(users)
          .where(eq(users.id, automation.userId))
          .limit(1)

        if (owner?.email) {
          const title = String(step.config?.['title'] || step.label || `Alerte : ${automation.name}`)
          const sent = await sendAutomationNotificationEmail({
            to: owner.email,
            firstName: owner.firstName,
            automationName: automation.name,
            title,
            summary: `Événement "${triggerEvent}" détecté par votre automatisation "${automation.name}".`,
            idempotencyKey: `${idempotencyKey}:email:${step.id}`,
          })
          logs.push(sent ? 'Email d’alerte transmis au fournisseur SMTP.' : 'Échec de transmission email (vérifier SMTP).')
        } else {
          logs.push('Email ignoré : adresse utilisateur introuvable.')
        }
      } else {
        logs.push(`Action "${step.type}" journalisée avec succès.`)
      }
    }

    await db
      .update(automations)
      .set({
        runCount: sql`${automations.runCount} + 1`,
        lastRunAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(automations.id, automation.id))
  } catch (err) {
    runStatus = 'failed'
    errorMsg = (err as Error).message
    logs.push(`Erreur : ${errorMsg}`)
    autoLogger.error({ automationId: automation.id, err: errorMsg }, 'Échec exécution automation')
  }

  const [run] = await db
    .insert(automationRuns)
    .values({
      automationId: automation.id,
      userId: automation.userId,
      idempotencyKey,
      triggerEvent,
      status: runStatus,
      payload,
      logs,
      error: errorMsg,
      durationMs: Date.now() - t0,
      startedAt,
      finishedAt: new Date(),
    })
    .returning()

  return { skippedDuplicate: false, run }
}

/**
 * Publie un événement métier dans l'Outbox et déclenche les automatisations correspondantes.
 */
export async function emitDomainEvent(event: DomainEventInput): Promise<void> {
  try {
    await ensureAutomationSchema()
    const db = getDatabase()
    const [outboxRow] = await db
      .insert(domainOutboxEvents)
      .values({
        eventType: event.eventType,
        actorUserId: event.actorUserId ?? null,
        companyId: event.companyId ?? null,
        entityType: event.entityType,
        entityId: event.entityId ?? null,
        payload: event.payload,
        status: 'pending',
      })
      .returning()

    const targetOwnerId = event.targetUserId || event.actorUserId
    const matchingAutomations = await db
      .select()
      .from(automations)
      .where(
        and(
          eq(automations.triggerType, event.eventType),
          eq(automations.enabled, true),
          ...(targetOwnerId ? [eq(automations.userId, targetOwnerId)] : [])
        )
      )

    for (const automation of matchingAutomations) {
      const idemKey = outboxRow
        ? `outbox:${outboxRow.id}:auto:${automation.id}`
        : `evt:${event.eventType}:${automation.id}:${event.entityId || Date.now()}`
      await executeAutomation(automation, event.eventType, event.payload, idemKey)
    }

    if (outboxRow) {
      await db
        .update(domainOutboxEvents)
        .set({ status: 'processed', attempts: 1, processedAt: new Date() })
        .where(eq(domainOutboxEvents.id, outboxRow.id))
    }
  } catch (err) {
    autoLogger.warn({ eventType: event.eventType, err: (err as Error).message }, 'Outbox automation non-bloquante')
  }
}
