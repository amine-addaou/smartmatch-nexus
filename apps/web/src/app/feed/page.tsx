'use client'

// ==============================================================================
// SmartMatch Nexus — Fil d'Actualité Professionnel (Nexus Feed)
// Publications, projets, réactions professionnelles, commentaires et partages
// ==============================================================================

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { BrandLogo } from '@/components/BrandLogo'
import { SocialProfileHeader } from '@/components/SocialProfileHeader'

interface PostAuthor {
  id: string
  name: string
  avatarUrl?: string
  role?: string
  headline?: string
  companyName?: string
  companyLogo?: string
}

interface PostItem {
  id: string
  content: string
  title?: string
  url?: string
  postType: string
  visibility: string
  pollData?: any
  projectData?: any
  likesCount: number
  commentsCount: number
  sharesCount: number
  createdAt: string
  userReaction?: string | null
  isSaved?: boolean
  media: Array<{ mediaUrl: string; mediaType: string }>
  author: PostAuthor
}

export default function FeedPage() {
  const [posts, setPosts] = useState<PostItem[]>([])
  const [loading, setLoading] = useState(true)
  const [currentUser, setCurrentUser] = useState<any>(null)

  // Composer state
  const [content, setContent] = useState('')
  const [postType, setPostType] = useState('text')
  const [title, setTitle] = useState('')
  const [mediaUrl, setMediaUrl] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [activeCommentsPostId, setActiveCommentsPostId] = useState<string | null>(null)
  const [postComments, setPostComments] = useState<Record<string, any[]>>({})
  const [commentText, setCommentText] = useState('')

  // Charger l'utilisateur et le fil d'actualité
  useEffect(() => {
    fetch('/api/v1/auth/me', { credentials: 'include' })
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.data?.user) setCurrentUser(d.data.user)
      })
      .catch(() => {})

    loadFeed()
  }, [])

  const loadFeed = async () => {
    try {
      setLoading(true)
      const res = await fetch('/api/v1/posts/feed', { credentials: 'include' })
      const data = await res.json()
      if (data.success && data.data) {
        setPosts(data.data)
      }
    } catch {
      // Ignorer ou afficher vide
    } finally {
      setLoading(false)
    }
  }

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!content.trim()) return

    try {
      setSubmitting(true)
      const payload: any = {
        content: content.trim(),
        postType,
        visibility: 'public',
      }
      if (title.trim()) payload.title = title.trim()
      if (mediaUrl.trim()) payload.mediaUrls = [mediaUrl.trim()]

      const res = await fetch('/api/v1/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      })

      if (res.ok) {
        setContent('')
        setTitle('')
        setMediaUrl('')
        loadFeed()
      }
    } catch (err) {
      console.error(err)
    } finally {
      setSubmitting(false)
    }
  }

  const handleReaction = async (postId: string, reactionType: string) => {
    try {
      const res = await fetch(`/api/v1/posts/${postId}/react`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ reactionType }),
      })
      const data = await res.json()
      if (data.success) {
        setPosts((prev) =>
          prev.map((p) => {
            if (p.id !== postId) return p
            const hadReaction = Boolean(p.userReaction)
            const newReaction = data.userReaction
            let newLikes = p.likesCount
            if (!hadReaction && newReaction) newLikes += 1
            if (hadReaction && !newReaction) newLikes = Math.max(0, newLikes - 1)
            return {
              ...p,
              userReaction: newReaction,
              likesCount: newLikes,
            }
          })
        )
      }
    } catch (err) {
      console.error(err)
    }
  }

  const toggleComments = async (postId: string) => {
    if (activeCommentsPostId === postId) {
      setActiveCommentsPostId(null)
      return
    }

    setActiveCommentsPostId(postId)
    try {
      const res = await fetch(`/api/v1/posts/${postId}/comments`, { credentials: 'include' })
      const data = await res.json()
      if (data.success) {
        setPostComments((prev) => ({ ...prev, [postId]: data.data || [] }))
      }
    } catch (err) {
      console.error(err)
    }
  }

  const handleAddComment = async (postId: string) => {
    if (!commentText.trim()) return

    try {
      const res = await fetch(`/api/v1/posts/${postId}/comment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ content: commentText.trim() }),
      })
      const data = await res.json()
      if (data.success) {
        setCommentText('')
        // Recharger les commentaires du post
        const refreshed = await fetch(`/api/v1/posts/${postId}/comments`, { credentials: 'include' })
        const rd = await refreshed.json()
        if (rd.success) {
          setPostComments((prev) => ({ ...prev, [postId]: rd.data || [] }))
        }
        // Incrémenter le compteur
        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, commentsCount: p.commentsCount + 1 } : p))
        )
      }
    } catch (err) {
      console.error(err)
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--bg-primary, #090D16)',
        color: 'var(--text-primary, #F3F4F6)',
        padding: '24px 20px 80px',
      }}
    >
      {/* Top Connected Profile Header */}
      <SocialProfileHeader currentSection="feed" />

      <div
        style={{
          maxWidth: '1100px',
          margin: '0 auto',
          display: 'grid',
          gridTemplateColumns: '260px 1fr 280px',
          gap: '24px',
          alignItems: 'start',
        }}
        className="feed-grid-layout"
      >
        {/* ==================================================================== */}
        {/* LEFT COLUMN: Profil Express & Navigation Rapide                       */}
        {/* ==================================================================== */}
        <aside style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div
            style={{
              background: 'var(--bg-surface, #111827)',
              border: '1px solid var(--border-default, rgba(255,255,255,0.08))',
              borderRadius: '16px',
              padding: '20px',
              textAlign: 'center',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            {currentUser?.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={currentUser.avatarUrl}
                alt="Avatar"
                style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '2px solid var(--accent-warm)',
                  margin: '0 auto 12px',
                  display: 'block',
                }}
              />
            ) : (
              <div
                style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                  color: '#030712',
                  fontSize: '1.4rem',
                  fontWeight: 900,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 12px',
                }}
              >
                {(() => {
                  const n = `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim() || currentUser?.email || 'N'
                  return n[0]?.toUpperCase() || 'N'
                })()}
              </div>
            )}
            <h3 style={{ fontSize: '1rem', fontWeight: 800, margin: '0 0 4px' }}>
              {(() => {
                const n = `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim()
                if (n) return n
                if (currentUser?.email) {
                  const handle = currentUser.email.split('@')[0]
                  const cleanTokens = handle.split(/[._-]/).filter((t: string) => !/^\d+$/.test(t) && t.length > 1)
                  if (cleanTokens.length > 0) return cleanTokens.map((t: string) => t.charAt(0).toUpperCase() + t.slice(1)).join(' ')
                  return handle.charAt(0).toUpperCase() + handle.slice(1)
                }
                return 'Membre Nexus'
              })()}
            </h3>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary, #9CA3AF)', margin: '0 0 16px' }}>
              {currentUser?.role === 'recruiter' ? 'Recruteur Partenaire' : 'Talent & Expert Technologique'}
            </p>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                borderTop: '1px solid var(--border-subtle, rgba(255,255,255,0.06))',
                paddingTop: '14px',
              }}
            >
              <Link
                href="/network"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.82rem',
                  color: 'var(--text-primary)',
                  textDecoration: 'none',
                  padding: '6px 8px',
                  borderRadius: '8px',
                }}
              >
                <span>🤝 Mon Réseau</span>
                <span style={{ color: 'var(--cyan, var(--accent-warm))', fontWeight: 700 }}>Explorer</span>
              </Link>
              <Link
                href="/messages"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.82rem',
                  color: 'var(--text-primary)',
                  textDecoration: 'none',
                  padding: '6px 8px',
                  borderRadius: '8px',
                }}
              >
                <span>💬 Messagerie</span>
                <span style={{ color: 'var(--cyan, var(--accent-warm))', fontWeight: 700 }}>Direct</span>
              </Link>
            </div>
          </div>
        </aside>

        {/* ==================================================================== */}
        {/* CENTER COLUMN: Compositeur de Post & Flux d'actualité                */}
        {/* ==================================================================== */}
        <main style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Post Composer */}
          <div
            style={{
              background: 'var(--bg-surface, #111827)',
              border: '1px solid var(--border-default, rgba(255,255,255,0.08))',
              borderRadius: '16px',
              padding: '18px',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <form onSubmit={handleCreatePost}>
              <div style={{ display: 'flex', gap: '10px', marginBottom: '12px' }}>
                <button
                  type="button"
                  onClick={() => setPostType('text')}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '8px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    border: '1px solid',
                    borderColor: postType === 'text' ? 'var(--cyan, var(--accent-warm))' : 'transparent',
                    background: postType === 'text' ? 'rgba(180, 83, 9, 0.12)' : 'var(--bg-tertiary, #1F2937)',
                    color: postType === 'text' ? 'var(--cyan, var(--accent-warm))' : 'var(--text-secondary, #9CA3AF)',
                    cursor: 'pointer',
                  }}
                >
                  📝 Publication
                </button>
                <button
                  type="button"
                  onClick={() => setPostType('project')}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '8px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    border: '1px solid',
                    borderColor: postType === 'project' ? 'var(--cyan, var(--accent-warm))' : 'transparent',
                    background: postType === 'project' ? 'rgba(180, 83, 9, 0.12)' : 'var(--bg-tertiary, #1F2937)',
                    color: postType === 'project' ? 'var(--cyan, var(--accent-warm))' : 'var(--text-secondary, #9CA3AF)',
                    cursor: 'pointer',
                  }}
                >
                  🚀 Réalisation / Projet
                </button>
                <button
                  type="button"
                  onClick={() => setPostType('article')}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '8px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    border: '1px solid',
                    borderColor: postType === 'article' ? 'var(--cyan, var(--accent-warm))' : 'transparent',
                    background: postType === 'article' ? 'rgba(180, 83, 9, 0.12)' : 'var(--bg-tertiary, #1F2937)',
                    color: postType === 'article' ? 'var(--cyan, var(--accent-warm))' : 'var(--text-secondary, #9CA3AF)',
                    cursor: 'pointer',
                  }}
                >
                  📰 Article
                </button>
              </div>

              {(postType === 'article' || postType === 'project') && (
                <input
                  type="text"
                  placeholder="Titre de votre projet ou article..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    border: '1px solid var(--border-default, rgba(255,255,255,0.1))',
                    background: 'var(--bg-tertiary, #1F2937)',
                    color: 'var(--text-primary)',
                    fontSize: '0.88rem',
                    marginBottom: '10px',
                    outline: 'none',
                  }}
                />
              )}

              <textarea
                placeholder="Exprimez-vous ou partagez une mise à jour professionnelle avec le réseau..."
                rows={3}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  border: '1px solid var(--border-default, rgba(255,255,255,0.1))',
                  background: 'var(--bg-tertiary, #1F2937)',
                  color: 'var(--text-primary)',
                  fontSize: '0.9rem',
                  resize: 'vertical',
                  outline: 'none',
                  marginBottom: '10px',
                }}
              />

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <input
                  type="url"
                  placeholder="Lien d'image optionnel (https://...)"
                  value={mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  style={{
                    flex: 1,
                    maxWidth: '300px',
                    padding: '6px 10px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle, rgba(255,255,255,0.06))',
                    background: 'var(--bg-secondary, #161F30)',
                    color: 'var(--text-secondary)',
                    fontSize: '0.78rem',
                    outline: 'none',
                  }}
                />

                <button
                  type="submit"
                  disabled={submitting || !content.trim()}
                  style={{
                    padding: '8px 20px',
                    borderRadius: '10px',
                    background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                    color: '#030712',
                    fontSize: '0.85rem',
                    fontWeight: 800,
                    border: 'none',
                    cursor: submitting || !content.trim() ? 'not-allowed' : 'pointer',
                    opacity: submitting || !content.trim() ? 0.6 : 1,
                  }}
                >
                  {submitting ? 'Publication...' : 'Publier'}
                </button>
              </div>
            </form>
          </div>

          {/* Posts Stream */}
          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              Chargement du fil d'actualité...
            </div>
          ) : posts.length === 0 ? (
            <div
              style={{
                background: 'var(--bg-surface, #111827)',
                border: '1px solid var(--border-default, rgba(255,255,255,0.08))',
                borderRadius: '16px',
                padding: '40px 20px',
                textAlign: 'center',
              }}
            >
              <span style={{ fontSize: '2.5rem', display: 'block', marginBottom: '10px' }}>🌐</span>
              <h4 style={{ fontSize: '1.1rem', fontWeight: 800, margin: '0 0 6px' }}>
                Bienvenue sur le Réseau Professionnel Nexus
              </h4>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', maxWidth: '420px', margin: '0 auto 16px' }}>
                Soyez le premier à partager une réflexion, un projet ou une annonce professionnelle !
              </p>
            </div>
          ) : (
            posts.map((p) => (
              <article
                key={p.id}
                style={{
                  background: 'var(--bg-surface, #111827)',
                  border: '1px solid var(--border-default, rgba(255,255,255,0.08))',
                  borderRadius: '16px',
                  padding: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                  boxShadow: 'var(--shadow-sm)',
                }}
              >
                {/* Author Header */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div
                      style={{
                        width: '42px',
                        height: '42px',
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                        color: '#030712',
                        fontSize: '1rem',
                        fontWeight: 900,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {p.author.avatarUrl ? (
                        <img src={p.author.avatarUrl} alt="" style={{ width: '100%', height: '100%', borderRadius: '50%' }} />
                      ) : (
                        p.author.name ? p.author.name.charAt(0).toUpperCase() : 'U'
                      )}
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                          {p.author.name}
                        </span>
                        {p.postType === 'project' && (
                          <span
                            style={{
                              fontSize: '0.65rem',
                              fontWeight: 800,
                              padding: '2px 6px',
                              borderRadius: '6px',
                              background: 'rgba(180, 83, 9, 0.2)',
                              color: '#A78BFA',
                            }}
                          >
                            PROJET
                          </span>
                        )}
                      </div>
                      <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {p.author.headline || 'Membre Nexus'}
                      </span>
                    </div>
                  </div>

                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {new Date(p.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                  </span>
                </div>

                {/* Content */}
                {p.title && (
                  <h4 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0, color: 'var(--cyan, var(--accent-warm))' }}>
                    {p.title}
                  </h4>
                )}

                <p style={{ fontSize: '0.9rem', lineHeight: 1.6, margin: 0, color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>
                  {p.content}
                </p>

                {/* Media */}
                {p.media && p.media.length > 0 && p.media[0] && (
                  <div style={{ borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
                    <img src={p.media[0].mediaUrl} alt="" style={{ width: '100%', maxHeight: '420px', objectFit: 'cover' }} />
                  </div>
                )}

                {/* Reaction Counters */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderTop: '1px solid var(--border-subtle, rgba(255,255,255,0.06))',
                    paddingTop: '10px',
                    fontSize: '0.78rem',
                    color: 'var(--text-muted)',
                  }}
                >
                  <span>👍 {p.likesCount} réactions</span>
                  <span>{p.commentsCount} commentaires</span>
                </div>

                {/* Action Buttons */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-around',
                    borderTop: '1px solid var(--border-subtle, rgba(255,255,255,0.06))',
                    paddingTop: '8px',
                  }}
                >
                  <button
                    onClick={() => handleReaction(p.id, 'like')}
                    style={{
                      background: p.userReaction ? 'rgba(180, 83, 9, 0.12)' : 'transparent',
                      color: p.userReaction ? 'var(--cyan, var(--accent-warm))' : 'var(--text-secondary)',
                      border: 'none',
                      padding: '6px 14px',
                      borderRadius: '8px',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <span>👍</span>
                    <span>{p.userReaction ? "J'aime (Actif)" : "J'aime"}</span>
                  </button>

                  <button
                    onClick={() => handleReaction(p.id, 'celebrate')}
                    style={{
                      background: 'transparent',
                      color: 'var(--text-secondary)',
                      border: 'none',
                      padding: '6px 14px',
                      borderRadius: '8px',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <span>👏</span>
                    <span>Bravo</span>
                  </button>

                  <button
                    onClick={() => toggleComments(p.id)}
                    style={{
                      background: activeCommentsPostId === p.id ? 'rgba(255,255,255,0.08)' : 'transparent',
                      color: 'var(--text-secondary)',
                      border: 'none',
                      padding: '6px 14px',
                      borderRadius: '8px',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <span>💬</span>
                    <span>Commenter</span>
                  </button>
                </div>

                {/* Comments Section Drawer */}
                {activeCommentsPostId === p.id && (
                  <div
                    style={{
                      borderTop: '1px solid var(--border-subtle)',
                      paddingTop: '12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input
                        type="text"
                        placeholder="Rédigez un commentaire professionnel..."
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleAddComment(p.id)
                        }}
                        style={{
                          flex: 1,
                          padding: '8px 12px',
                          borderRadius: '8px',
                          border: '1px solid var(--border-default)',
                          background: 'var(--bg-tertiary)',
                          color: 'var(--text-primary)',
                          fontSize: '0.82rem',
                          outline: 'none',
                        }}
                      />
                      <button
                        onClick={() => handleAddComment(p.id)}
                        disabled={!commentText.trim()}
                        style={{
                          padding: '8px 14px',
                          borderRadius: '8px',
                          background: 'var(--cyan, var(--accent-warm))',
                          color: '#030712',
                          fontWeight: 700,
                          fontSize: '0.8rem',
                          border: 'none',
                          cursor: 'pointer',
                        }}
                      >
                        Envoyer
                      </button>
                    </div>

                    {/* Existing Comments List */}
                    {(postComments[p.id] || []).map((c) => (
                      <div
                        key={c.id}
                        style={{
                          padding: '8px 12px',
                          borderRadius: '10px',
                          background: 'var(--bg-tertiary, #1F2937)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '2px',
                        }}
                      >
                        <span style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                          {c.authorFirstName} {c.authorLastName}
                        </span>
                        <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: 0 }}>
                          {c.content}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            ))
          )}
        </main>

        {/* ==================================================================== */}
        {/* RIGHT COLUMN: Opportunités & Découverte                              */}
        {/* ==================================================================== */}
        <aside style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div
            style={{
              background: 'var(--bg-surface, #111827)',
              border: '1px solid var(--border-default, rgba(255,255,255,0.08))',
              borderRadius: '16px',
              padding: '18px',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <h4 style={{ fontSize: '0.88rem', fontWeight: 800, margin: '0 0 10px', color: 'var(--cyan, var(--accent-warm))' }}>
              Opportunités en Direct
            </h4>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: '0 0 14px' }}>
              Le moteur sémantique analyse vos affinités professionnelles en temps réel.
            </p>
            <Link
              href="/jobs"
              style={{
                display: 'block',
                textAlign: 'center',
                padding: '8px 12px',
                borderRadius: '8px',
                background: 'rgba(180, 83, 9, 0.08)',
                border: '1px solid rgba(180, 83, 9, 0.25)',
                color: 'var(--cyan, var(--accent-warm))',
                fontSize: '0.8rem',
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              Consulter les Offres Maroc & Monde
            </Link>
          </div>
        </aside>
      </div>
    </div>
  )
}
