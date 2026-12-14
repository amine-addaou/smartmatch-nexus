// ==============================================================================
// SmartMatch Nexus — Schéma Automation Hub & Domain Outbox
// ==============================================================================

import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  integer,
  jsonb,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { users } from './users'
import { companies } from './recruiter'

export interface AutomationRuleCondition {
  field: string
  op: 'eq' | 'neq' | 'gte' | 'lte' | 'contains' | 'in'
  value: string | number | boolean | string[]
}

export interface AutomationConditionGroup {
  operator: 'AND' | 'OR'
  rules: AutomationRuleCondition[]
}

export interface AutomationActionStep {
  id: string
  type: 'notify_in_app' | 'create_task_reminder' | 'ai_summary' | 'send_email'
  label: string
  config: Record<string, unknown>
}

export interface AutomationWorkflowNode {
  id: string
  kind: 'trigger' | 'condition' | 'action'
  title: string
  subtitle?: string | undefined
  x: number
  y: number
}

export interface AutomationWorkflowEdge {
  from: string
  to: string
  label?: string | undefined
}

export interface AutomationWorkflowGraph {
  nodes: AutomationWorkflowNode[]
  edges: AutomationWorkflowEdge[]
}

export const automations = pgTable(
  'automations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
    name: varchar('name', { length: 180 }).notNull(),
    description: text('description'),
    roleScope: varchar('role_scope', { length: 40 }).notNull().default('candidate'),
    enabled: boolean('enabled').notNull().default(true),
    triggerType: varchar('trigger_type', { length: 80 }).notNull(),
    conditions: jsonb('conditions').$type<AutomationConditionGroup>().notNull().default({ operator: 'AND', rules: [] }),
    actions: jsonb('actions').$type<AutomationActionStep[]>().notNull().default([]),
    workflowGraph: jsonb('workflow_graph').$type<AutomationWorkflowGraph>(),
    runCount: integer('run_count').notNull().default(0),
    lastRunAt: timestamp('last_run_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    userIdx: index('automations_user_id_idx').on(table.userId),
    triggerEnabledIdx: index('automations_trigger_enabled_idx').on(table.triggerType, table.enabled),
  })
)

export const automationRuns = pgTable(
  'automation_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    automationId: uuid('automation_id')
      .notNull()
      .references(() => automations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    idempotencyKey: varchar('idempotency_key', { length: 220 }).notNull(),
    triggerEvent: varchar('trigger_event', { length: 100 }).notNull(),
    status: varchar('status', { length: 30 }).notNull().default('queued'),
    payload: jsonb('payload').$type<Record<string, unknown>>(),
    logs: jsonb('logs').$type<string[]>().notNull().default([]),
    error: text('error'),
    durationMs: integer('duration_ms'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    idempotencyUniqueIdx: uniqueIndex('automation_runs_idempotency_unique_idx').on(table.idempotencyKey),
    automationIdx: index('automation_runs_automation_id_idx').on(table.automationId),
  })
)

export const domainOutboxEvents = pgTable(
  'domain_outbox_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventType: varchar('event_type', { length: 100 }).notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
    entityType: varchar('entity_type', { length: 80 }).notNull(),
    entityId: uuid('entity_id'),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    status: varchar('status', { length: 30 }).notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    statusIdx: index('domain_outbox_events_status_idx').on(table.status),
  })
)

export type Automation = typeof automations.$inferSelect
export type NewAutomation = typeof automations.$inferInsert
export type AutomationRun = typeof automationRuns.$inferSelect
export type DomainOutboxEvent = typeof domainOutboxEvents.$inferSelect
