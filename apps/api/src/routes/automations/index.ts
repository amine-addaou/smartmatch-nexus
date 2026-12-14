// ==============================================================================
// SmartMatch Nexus — Routes Automation Hub & Visual Workflow Builder
// ==============================================================================

import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import {
  getDatabase,
  automations,
  automationRuns,
  recruiterProfiles,
} from '@smartmatch/database'
import { ErrorCodes } from '@smartmatch/shared'
import { eq, and, desc } from 'drizzle-orm'
import { requireAuth } from '../../lib/auth.js'
import {
  getAutomationTemplates,
  buildDefaultWorkflowGraph,
  executeAutomation,
  evaluateConditions,
  ensureAutomationSchema,
} from '../../services/automation-engine.js'

const ruleSchema = z.object({
  field: z.string().min(1).max(120),
  op: z.enum(['eq', 'neq', 'gte', 'lte', 'contains', 'in']),
  value: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]),
})

const conditionGroupSchema = z.object({
  operator: z.enum(['AND', 'OR']).default('AND'),
  rules: z.array(ruleSchema).default([]),
})

const actionStepSchema = z.object({
  id: z.string().min(1).max(80),
  type: z.enum(['notify_in_app', 'create_task_reminder', 'ai_summary', 'send_email']),
  label: z.string().min(1).max(180),
  config: z.record(z.unknown()).default({}),
})

const createAutomationSchema = z.object({
  name: z.string().min(2).max(180),
  description: z.string().max(1000).optional(),
  triggerType: z.string().min(2).max(80),
  enabled: z.boolean().default(true),
  conditions: conditionGroupSchema.default({ operator: 'AND', rules: [] }),
  actions: z.array(actionStepSchema).min(1).max(10),
  workflowGraph: z.object({
    nodes: z.array(z.any()),
    edges: z.array(z.any()),
  }).optional(),
})

const updateAutomationSchema = createAutomationSchema.partial()

export const automationRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', requireAuth)
  app.addHook('preHandler', async () => {
    await ensureAutomationSchema()
  })

  // GET /api/v1/automations/templates
  app.get('/templates', async (request, reply) => {
    const role = request.currentUser?.role || 'candidate'
    return reply.send({
      success: true,
      data: getAutomationTemplates(role),
    })
  })

  // GET /api/v1/automations
  app.get('/', async (request, reply) => {
    const db = getDatabase()
    const userId = request.currentUser!.id

    const list = await db
      .select()
      .from(automations)
      .where(eq(automations.userId, userId))
      .orderBy(desc(automations.updatedAt))

    return reply.send({
      success: true,
      data: list,
    })
  })

  // POST /api/v1/automations
  app.post('/', async (request, reply) => {
    const input = createAutomationSchema.parse(request.body)
    const db = getDatabase()
    const userId = request.currentUser!.id
    const role = request.currentUser!.role

    let companyId: string | null = null
    if (role === 'recruiter' || role === 'company_admin') {
      const [rec] = await db
        .select({ companyId: recruiterProfiles.companyId })
        .from(recruiterProfiles)
        .where(eq(recruiterProfiles.userId, userId))
        .limit(1)
      companyId = rec?.companyId ?? null
    }

    const graph =
      input.workflowGraph ??
      buildDefaultWorkflowGraph(input.triggerType, input.conditions, input.actions)

    const [created] = await db
      .insert(automations)
      .values({
        userId,
        companyId,
        name: input.name,
        description: input.description ?? null,
        roleScope: role,
        enabled: input.enabled,
        triggerType: input.triggerType,
        conditions: input.conditions,
        actions: input.actions,
        workflowGraph: graph,
      })
      .returning()

    return reply.status(201).send({
      success: true,
      data: created,
    })
  })

  // PATCH /api/v1/automations/:id
  app.patch('/:id', {
    schema: { params: z.object({ id: z.string().uuid() }) },
  }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = updateAutomationSchema.parse(request.body)
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [existing] = await db
      .select()
      .from(automations)
      .where(and(eq(automations.id, id), eq(automations.userId, userId)))
      .limit(1)

    if (!existing) {
      return reply.status(404).send({
        success: false,
        error: { code: ErrorCodes.NOT_FOUND, message: 'Automatisation introuvable' },
      })
    }

    const nextTrigger = input.triggerType ?? existing.triggerType
    const nextConditions = input.conditions ?? existing.conditions
    const nextActions = input.actions ?? existing.actions
    const nextGraph =
      input.workflowGraph ??
      buildDefaultWorkflowGraph(nextTrigger, nextConditions, nextActions)

    const [updated] = await db
      .update(automations)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description ?? null } : {}),
        ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
        triggerType: nextTrigger,
        conditions: nextConditions,
        actions: nextActions,
        workflowGraph: nextGraph,
        updatedAt: new Date(),
      })
      .where(and(eq(automations.id, id), eq(automations.userId, userId)))
      .returning()

    return reply.send({
      success: true,
      data: updated,
    })
  })

  // DELETE /api/v1/automations/:id
  app.delete('/:id', {
    schema: { params: z.object({ id: z.string().uuid() }) },
  }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [deleted] = await db
      .delete(automations)
      .where(and(eq(automations.id, id), eq(automations.userId, userId)))
      .returning({ id: automations.id })

    if (!deleted) {
      return reply.status(404).send({
        success: false,
        error: { code: ErrorCodes.NOT_FOUND, message: 'Automatisation introuvable' },
      })
    }

    return reply.send({ success: true, data: { deletedId: deleted.id } })
  })

  // POST /api/v1/automations/:id/test
  app.post('/:id/test', {
    schema: { params: z.object({ id: z.string().uuid() }) },
  }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const db = getDatabase()
    const userId = request.currentUser!.id
    const body = (request.body as { samplePayload?: Record<string, unknown>; dryRun?: boolean } | undefined) || {}

    const [automation] = await db
      .select()
      .from(automations)
      .where(and(eq(automations.id, id), eq(automations.userId, userId)))
      .limit(1)

    if (!automation) {
      return reply.status(404).send({
        success: false,
        error: { code: ErrorCodes.NOT_FOUND, message: 'Automatisation introuvable' },
      })
    }

    const defaultPayload: Record<string, unknown> = {
      overallScore: 84,
      status: 'shortlisted',
      contractType: 'cdi',
      city: 'Casablanca',
      jobTitle: 'Ingénieur Sécurité & Cloud',
    }
    const payload = body.samplePayload || defaultPayload

    if (body.dryRun) {
      const wouldRun = evaluateConditions(automation.conditions, payload)
      return reply.send({
        success: true,
        data: {
          dryRun: true,
          conditionsMatched: wouldRun,
          payload,
          plannedSteps: automation.actions.map((a) => `${a.label} (${a.type})`),
        },
      })
    }

    const result = await executeAutomation(
      automation,
      `${automation.triggerType}:manual_test`,
      payload,
      `manual-test:${automation.id}:${Date.now()}`
    )

    return reply.send({
      success: true,
      data: result.run,
    })
  })

  // GET /api/v1/automations/:id/runs
  app.get('/:id/runs', {
    schema: { params: z.object({ id: z.string().uuid() }) },
  }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const db = getDatabase()
    const userId = request.currentUser!.id

    const [automation] = await db
      .select({ id: automations.id })
      .from(automations)
      .where(and(eq(automations.id, id), eq(automations.userId, userId)))
      .limit(1)

    if (!automation) {
      return reply.status(404).send({
        success: false,
        error: { code: ErrorCodes.NOT_FOUND, message: 'Automatisation introuvable' },
      })
    }

    const runs = await db
      .select()
      .from(automationRuns)
      .where(eq(automationRuns.automationId, id))
      .orderBy(desc(automationRuns.createdAt))
      .limit(30)

    return reply.send({
      success: true,
      data: runs,
    })
  })
}
