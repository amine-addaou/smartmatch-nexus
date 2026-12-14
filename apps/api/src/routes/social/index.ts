// ==============================================================================
// SmartMatch Nexus — Routes Social Professionnel (Nexus Feed & Publications)
// Publications, fil d'actualité, commentaires, réactions et sauvegardes
// ==============================================================================

import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import {
  getDatabase,
  users,
  candidateProfiles,
  recruiterProfiles,
  companies,
  posts,
  postMedia,
  postReactions,
  postComments,
  savedPosts,
  hiddenPosts,
  connections,
  follows,
} from '@smartmatch/database'
import { eq, and, or, sql, desc, inArray } from 'drizzle-orm'
import { requireAuth } from '../../lib/auth.js'
import { logger } from '../../lib/logger.js'

const socialLogger = logger.child({ module: 'social-routes' })

export const socialRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', requireAuth)

  // ===========================================================================
  // POST /api/v1/posts — Créer une publication professionnelle
  // ===========================================================================
  app.post(
    '/',
    {
      schema: {
        body: z.object({
          content: z.string().min(1).max(5000),
          postType: z.enum(['text', 'image', 'video', 'document', 'article', 'project', 'achievement', 'job_offer', 'poll']).default('text'),
          visibility: z.enum(['public', 'connections_only', 'members_only']).default('public'),
          title: z.string().max(300).optional(),
          url: z.string().url().max(1000).optional(),
          companyId: z.string().uuid().optional(),
          jobId: z.string().uuid().optional(),
          mediaUrls: z.array(z.string().url()).optional(),
          pollData: z.object({
            question: z.string(),
            options: z.array(z.object({ id: z.string(), text: z.string(), voteCount: z.number().default(0) })),
            endsAt: z.string(),
          }).optional(),
          projectData: z.object({
            projectName: z.string().optional(),
            technologies: z.array(z.string()).optional(),
            role: z.string().optional(),
            results: z.string().optional(),
            demoUrl: z.string().optional(),
            repoUrl: z.string().optional(),
          }).optional(),
        }),
      },
    },
    async (request, reply) => {
      const currentUserId = request.currentUser!.id
      const body = request.body as any
      const db = getDatabase()

      const [newPost] = await db
        .insert(posts)
        .values({
          authorId: currentUserId,
          companyId: body.companyId || null,
          jobId: body.jobId || null,
          postType: body.postType,
          visibility: body.visibility,
          content: body.content,
          title: body.title || null,
          url: body.url || null,
          pollData: body.pollData || null,
          projectData: body.projectData || null,
        })
        .returning()

      if (!newPost) {
        throw new Error('Impossible de créer la publication')
      }

      // Insérer les médias associés si présents
      if (body.mediaUrls && body.mediaUrls.length > 0) {
        for (let i = 0; i < body.mediaUrls.length; i++) {
          await db.insert(postMedia).values({
            postId: newPost.id,
            mediaUrl: body.mediaUrls[i],
            mediaType: body.postType === 'video' ? 'video' : 'image',
            mimeType: 'image/jpeg',
            displayOrder: i,
          })
        }
      }

      return reply.status(201).send({ success: true, data: newPost })
    }
  )

  // ===========================================================================
  // GET /api/v1/posts/feed — Fil d'actualité professionnel unifié
  // ===========================================================================
  app.get('/feed', async (request, reply) => {
    const currentUserId = request.currentUser!.id
    const db = getDatabase()

    // 1. Récupérer les publications récentes non masquées
    const feedPosts = await db
      .select({
        id: posts.id,
        authorId: posts.authorId,
        companyId: posts.companyId,
        jobId: posts.jobId,
        postType: posts.postType,
        visibility: posts.visibility,
        content: posts.content,
        title: posts.title,
        url: posts.url,
        pollData: posts.pollData,
        projectData: posts.projectData,
        likesCount: posts.likesCount,
        commentsCount: posts.commentsCount,
        sharesCount: posts.sharesCount,
        createdAt: posts.createdAt,
        authorFirstName: users.firstName,
        authorLastName: users.lastName,
        authorAvatar: users.avatarUrl,
        authorRole: users.role,
        companyName: companies.name,
        companyLogo: companies.logoUrl,
      })
      .from(posts)
      .innerJoin(users, eq(posts.authorId, users.id))
      .leftJoin(companies, eq(posts.companyId, companies.id))
      .where(sql`${posts.deletedAt} IS NULL`)
      .orderBy(desc(posts.createdAt))
      .limit(30)

    if (feedPosts.length === 0) {
      return reply.send({ success: true, count: 0, data: [] })
    }

    const postIds = feedPosts.map((p) => p.id)

    // 2. Vérifier les réactions de l'utilisateur actuel
    const userReactions = await db
      .select({
        postId: postReactions.postId,
        reactionType: postReactions.reactionType,
      })
      .from(postReactions)
      .where(and(eq(postReactions.userId, currentUserId), inArray(postReactions.postId, postIds)))

    const reactionMap = new Map(userReactions.map((r) => [r.postId, r.reactionType]))

    // 3. Vérifier les posts sauvegardés par l'utilisateur
    const userSaved = await db
      .select({ postId: savedPosts.postId })
      .from(savedPosts)
      .where(and(eq(savedPosts.userId, currentUserId), inArray(savedPosts.postId, postIds)))

    const savedSet = new Set(userSaved.map((s) => s.postId))

    // 4. Charger les médias
    const mediaList = await db
      .select({
        postId: postMedia.postId,
        mediaUrl: postMedia.mediaUrl,
        mediaType: postMedia.mediaType,
      })
      .from(postMedia)
      .where(inArray(postMedia.postId, postIds))

    const mediaMap = new Map<string, Array<{ mediaUrl: string; mediaType: string }>>()
    for (const m of mediaList) {
      const arr = mediaMap.get(m.postId) || []
      arr.push({ mediaUrl: m.mediaUrl, mediaType: m.mediaType })
      mediaMap.set(m.postId, arr)
    }

    // Récupérer les titres / headlines des auteurs
    const authorIds = [...new Set(feedPosts.map((p) => p.authorId))]
    const candHeadlines = await db
      .select({ userId: candidateProfiles.userId, headline: candidateProfiles.headline })
      .from(candidateProfiles)
      .where(inArray(candidateProfiles.userId, authorIds))

    const recHeadlines = await db
      .select({ userId: recruiterProfiles.userId, jobTitle: recruiterProfiles.jobTitle })
      .from(recruiterProfiles)
      .where(inArray(recruiterProfiles.userId, authorIds))

    const candMap = new Map(candHeadlines.map((c) => [c.userId, c.headline]))
    const recMap = new Map(recHeadlines.map((r) => [r.userId, r.jobTitle]))

    const formatted = feedPosts.map((p) => {
      const authorHeadline = candMap.get(p.authorId) || recMap.get(p.authorId) || 'Professionnel Nexus'
      const authorName = `${p.authorFirstName || ''} ${p.authorLastName || ''}`.trim() || 'Membre Nexus'

      return {
        id: p.id,
        content: p.content,
        title: p.title,
        url: p.url,
        postType: p.postType,
        visibility: p.visibility,
        pollData: p.pollData,
        projectData: p.projectData,
        likesCount: p.likesCount,
        commentsCount: p.commentsCount,
        sharesCount: p.sharesCount,
        createdAt: p.createdAt,
        userReaction: reactionMap.get(p.id) || null,
        isSaved: savedSet.has(p.id),
        media: mediaMap.get(p.id) || [],
        author: {
          id: p.authorId,
          name: authorName,
          avatarUrl: p.authorAvatar,
          role: p.authorRole,
          headline: authorHeadline,
          companyName: p.companyName,
          companyLogo: p.companyLogo,
        },
      }
    })

    return reply.send({ success: true, count: formatted.length, data: formatted })
  })

  // ===========================================================================
  // POST /api/v1/posts/:id/react — Réagir à une publication
  // ===========================================================================
  app.post(
    '/:id/react',
    {
      schema: {
        body: z.object({
          reactionType: z.enum(['like', 'celebrate', 'support', 'insightful']).default('like'),
        }),
      },
    },
    async (request, reply) => {
      const currentUserId = request.currentUser!.id
      const { id: postId } = request.params as { id: string }
      const { reactionType } = request.body as { reactionType: 'like' | 'celebrate' | 'support' | 'insightful' }
      const db = getDatabase()

      // Vérifier si déjà réagi
      const [existing] = await db
        .select()
        .from(postReactions)
        .where(and(eq(postReactions.postId, postId), eq(postReactions.userId, currentUserId)))
        .limit(1)

      if (existing) {
        if (existing.reactionType === reactionType) {
          // Supprimer la réaction (toggle off)
          await db.delete(postReactions).where(eq(postReactions.id, existing.id))
          await db
            .update(posts)
            .set({ likesCount: sql`GREATEST(0, ${posts.likesCount} - 1)` })
            .where(eq(posts.id, postId))

          return reply.send({ success: true, userReaction: null })
        } else {
          // Mettre à jour le type de réaction
          await db
            .update(postReactions)
            .set({ reactionType })
            .where(eq(postReactions.id, existing.id))

          return reply.send({ success: true, userReaction: reactionType })
        }
      }

      // Nouvelle réaction
      await db.insert(postReactions).values({
        postId,
        userId: currentUserId,
        reactionType,
      })

      await db
        .update(posts)
        .set({ likesCount: sql`${posts.likesCount} + 1` })
        .where(eq(posts.id, postId))

      return reply.send({ success: true, userReaction: reactionType })
    }
  )

  // ===========================================================================
  // POST /api/v1/posts/:id/comment — Commenter une publication
  // ===========================================================================
  app.post(
    '/:id/comment',
    {
      schema: {
        body: z.object({
          content: z.string().min(1).max(2000),
          parentCommentId: z.string().uuid().optional(),
        }),
      },
    },
    async (request, reply) => {
      const currentUserId = request.currentUser!.id
      const { id: postId } = request.params as { id: string }
      const { content, parentCommentId } = request.body as { content: string; parentCommentId?: string }
      const db = getDatabase()

      const [newComment] = await db
        .insert(postComments)
        .values({
          postId,
          authorId: currentUserId,
          parentCommentId: parentCommentId || null,
          content,
        })
        .returning()

      // Incrémenter le compteur de commentaires
      await db
        .update(posts)
        .set({ commentsCount: sql`${posts.commentsCount} + 1` })
        .where(eq(posts.id, postId))

      return reply.status(201).send({ success: true, data: newComment })
    }
  )

  // ===========================================================================
  // GET /api/v1/posts/:id/comments — Obtenir les commentaires d'un post
  // ===========================================================================
  app.get('/:id/comments', async (request, reply) => {
    const { id: postId } = request.params as { id: string }
    const db = getDatabase()

    const commentsList = await db
      .select({
        id: postComments.id,
        content: postComments.content,
        parentCommentId: postComments.parentCommentId,
        createdAt: postComments.createdAt,
        authorId: postComments.authorId,
        authorFirstName: users.firstName,
        authorLastName: users.lastName,
        authorAvatar: users.avatarUrl,
      })
      .from(postComments)
      .innerJoin(users, eq(postComments.authorId, users.id))
      .where(eq(postComments.postId, postId))
      .orderBy(postComments.createdAt)

    return reply.send({ success: true, count: commentsList.length, data: commentsList })
  })

  // ===========================================================================
  // POST /api/v1/posts/:id/save — Sauvegarder/Favoriser un post
  // ===========================================================================
  app.post('/:id/save', async (request, reply) => {
    const currentUserId = request.currentUser!.id
    const { id: postId } = request.params as { id: string }
    const db = getDatabase()

    const [existing] = await db
      .select()
      .from(savedPosts)
      .where(and(eq(savedPosts.postId, postId), eq(savedPosts.userId, currentUserId)))
      .limit(1)

    if (existing) {
      await db.delete(savedPosts).where(eq(savedPosts.id, existing.id))
      return reply.send({ success: true, isSaved: false })
    }

    await db.insert(savedPosts).values({ postId, userId: currentUserId })
    return reply.send({ success: true, isSaved: true })
  })

  // ===========================================================================
  // DELETE /api/v1/posts/:id — Supprimer sa publication
  // ===========================================================================
  app.delete('/:id', async (request, reply) => {
    const currentUserId = request.currentUser!.id
    const { id: postId } = request.params as { id: string }
    const db = getDatabase()

    const [deleted] = await db
      .update(posts)
      .set({ deletedAt: new Date() })
      .where(and(eq(posts.id, postId), eq(posts.authorId, currentUserId)))
      .returning()

    if (!deleted) {
      return reply.status(403).send({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Action impossible sur cette publication' },
      })
    }

    return reply.send({ success: true, message: 'Publication supprimée' })
  })
}

