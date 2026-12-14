// ==============================================================================
// SmartMatch Nexus — Schéma Social Professionnel (Nexus Feed & Publications)
// Posts, médias, sondages, commentaires, réactions, partages et sauvegardes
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
  pgEnum,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core'
import { users } from './users'
import { companies, jobs } from './recruiter'

// ==============================================================================
// Enums Social
// ==============================================================================

export const postTypeEnum = pgEnum('post_type', [
  'text',
  'image',
  'video',
  'document',
  'article',
  'project',
  'achievement',
  'job_offer',
  'poll',
])

export const postVisibilityEnum = pgEnum('post_visibility', [
  'public',           // Visible par tous
  'connections_only', // Uniquement les connexions
  'members_only',     // Utilisateurs connectés
])

export const reactionTypeEnum = pgEnum('reaction_type', [
  'like',        // J'aime 👍
  'celebrate',   // Bravo 👏
  'support',     // Soutien 🤝
  'insightful',  // Intéressant 💡
])

export const commentStatusEnum = pgEnum('comment_status', [
  'published',
  'edited',
  'deleted',
])

// ==============================================================================
// Table posts — Publications professionnelles
// ==============================================================================

export const posts = pgTable(
  'posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    companyId: uuid('company_id').references(() => companies.id, {
      onDelete: 'set null',
    }), // Si posté au nom d'une page entreprise
    jobId: uuid('job_id').references(() => jobs.id, {
      onDelete: 'set null',
    }), // Si lié à une offre d'emploi

    postType: postTypeEnum('post_type').notNull().default('text'),
    visibility: postVisibilityEnum('visibility').notNull().default('public'),

    content: text('content').notNull(),
    title: varchar('title', { length: 300 }), // Utilisé pour articles/projets
    url: varchar('url', { length: 1000 }), // Lien externe ou ressource

    // Données de sondage structurées (si postType === 'poll')
    pollData: jsonb('poll_data').$type<{
      question: string
      options: Array<{ id: string; text: string; voteCount: number }>
      endsAt: string
    }>(),

    // Données de projet / réalisation structurées (si postType === 'project' | 'achievement')
    projectData: jsonb('project_data').$type<{
      projectName?: string
      technologies?: string[]
      role?: string
      results?: string
      demoUrl?: string
      repoUrl?: string
    }>(),

    // Compteurs dénormalisés synchronisés
    likesCount: integer('likes_count').notNull().default(0),
    commentsCount: integer('comments_count').notNull().default(0),
    sharesCount: integer('shares_count').notNull().default(0),

    isPinned: boolean('is_pinned').notNull().default(false),
    editedAt: timestamp('edited_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => ({
    authorIdx: index('posts_author_idx').on(table.authorId),
    companyIdx: index('posts_company_idx').on(table.companyId),
    createdAtIdx: index('posts_created_at_idx').on(table.createdAt),
    typeIdx: index('posts_type_idx').on(table.postType),
    visibilityIdx: index('posts_visibility_idx').on(table.visibility),
  })
)

// ==============================================================================
// Table post_media — Médias attachés aux publications
// ==============================================================================

export const postMedia = pgTable(
  'post_media',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    mediaUrl: text('media_url').notNull(),
    mediaType: varchar('media_type', { length: 50 }).notNull(), // 'image' | 'video' | 'document'
    mimeType: varchar('mime_type', { length: 100 }).notNull(),
    fileSizeBytes: integer('file_size_bytes'),
    displayOrder: integer('display_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    postIdx: index('post_media_post_idx').on(table.postId),
  })
)

// ==============================================================================
// Table post_reactions — Réactions professionnelles
// ==============================================================================

export const postReactions = pgTable(
  'post_reactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reactionType: reactionTypeEnum('reaction_type').notNull().default('like'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    uniqueReactionIdx: uniqueIndex('post_reactions_unique_idx').on(
      table.postId,
      table.userId
    ),
    postIdx: index('post_reactions_post_idx').on(table.postId),
    userIdx: index('post_reactions_user_idx').on(table.userId),
  })
)

// ==============================================================================
// Table post_comments — Commentaires et réponses
// ==============================================================================

export const postComments = pgTable(
  'post_comments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    parentCommentId: uuid('parent_comment_id'), // Pour les réponses hiérarchiques
    content: text('content').notNull(),
    status: commentStatusEnum('status').notNull().default('published'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    postIdx: index('post_comments_post_idx').on(table.postId),
    authorIdx: index('post_comments_author_idx').on(table.authorId),
    parentIdx: index('post_comments_parent_idx').on(table.parentCommentId),
  })
)

// ==============================================================================
// Table saved_posts — Publications enregistrées par l'utilisateur
// ==============================================================================

export const savedPosts = pgTable(
  'saved_posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    savedAt: timestamp('saved_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    uniqueSavedIdx: uniqueIndex('saved_posts_unique_idx').on(
      table.userId,
      table.postId
    ),
    userIdx: index('saved_posts_user_idx').on(table.userId),
  })
)

// ==============================================================================
// Table hidden_posts — Publications masquées du fil
// ==============================================================================

export const hiddenPosts = pgTable(
  'hidden_posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    hiddenAt: timestamp('hidden_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    uniqueHiddenIdx: uniqueIndex('hidden_posts_unique_idx').on(
      table.userId,
      table.postId
    ),
  })
)

// ==============================================================================
// Table hidden_authors — Auteurs masqués du fil
// ==============================================================================

export const hiddenAuthors = pgTable(
  'hidden_authors',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    hiddenAt: timestamp('hidden_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    uniqueHiddenAuthorIdx: uniqueIndex('hidden_authors_unique_idx').on(
      table.userId,
      table.authorId
    ),
  })
)
