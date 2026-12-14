-- Migration SQL pour Automation Hub & Domain Outbox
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

CREATE INDEX IF NOT EXISTS "automations_user_id_idx" ON "automations" ("user_id");
CREATE INDEX IF NOT EXISTS "automations_trigger_enabled_idx" ON "automations" ("trigger_type", "enabled");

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

CREATE UNIQUE INDEX IF NOT EXISTS "automation_runs_idempotency_unique_idx" ON "automation_runs" ("idempotency_key");
CREATE INDEX IF NOT EXISTS "automation_runs_automation_id_idx" ON "automation_runs" ("automation_id");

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

CREATE INDEX IF NOT EXISTS "domain_outbox_events_status_idx" ON "domain_outbox_events" ("status");
