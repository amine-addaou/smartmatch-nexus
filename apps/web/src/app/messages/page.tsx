'use client'

// ==============================================================================
// SmartMatch Nexus — Messagerie Professionnelle Sécurisée
// Conversations directes, historique synchronisé et messagerie en temps réel
// ==============================================================================

import { useState, useEffect, useRef, useCallback, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { SocialProfileHeader } from '@/components/SocialProfileHeader'
import { useRealtimeEvents } from '@/hooks/useRealtimeMessages'

interface ConversationSummary {
  id: string
  type: string
  title: string
  avatarUrl?: string
  lastMessageText?: string
  lastMessageAt?: string
  participants: Array<{ id: string; name: string; avatarUrl?: string; role?: string }>
}

interface MessageItem {
  id: string
  senderId: string
  senderName: string
  senderAvatar?: string
  isSelf: boolean
  content: string
  messageType: string
  attachmentUrl?: string
  attachmentName?: string
  createdAt: string
  status: string
}

function MessagesContent() {
  const searchParams = useSearchParams()
  const targetUserId = searchParams.get('user')

  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [activeConvId, setActiveConvId] = useState<string | null>(null)
  const [messages, setMessages] = useState<MessageItem[]>([])
  const [inputText, setInputText] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // People Search, Invitations & Direct Messaging inside Messenger
  const [peopleQuery, setPeopleQuery] = useState('')
  const [peopleResults, setPeopleResults] = useState<Array<{ id: string; userId: string; name: string; subtitle: string; avatarUrl?: string; profileUrl?: string }>>([])
  const [searchingPeople, setSearchingPeople] = useState(false)
  const [invitedIds, setInvitedIds] = useState<Record<string, boolean>>({})
  const [followedIds, setFollowedIds] = useState<Record<string, boolean>>({})
  const [socialFeedback, setSocialFeedback] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const timer = setTimeout(async () => {
      setSearchingPeople(true)
      try {
        if (peopleQuery.trim().length >= 2) {
          const res = await fetch(`/api/v1/search?q=${encodeURIComponent(peopleQuery.trim())}&category=candidates&limit=8`, { credentials: 'include' })
          if (res.ok && active) {
            const j = await res.json()
            const list = [...(j.results?.candidates || []), ...(j.results?.recruiters || [])]
            setPeopleResults(
              list.map((item: any) => ({
                id: item.id,
                userId: item.userId || item.id,
                name: item.title || 'Membre',
                subtitle: item.subtitle || 'SmartMatch Nexus',
                avatarUrl: item.avatarUrl,
                profileUrl: item.url,
              }))
            )
          }
        } else {
          const res = await fetch('/api/v1/network/suggestions', { credentials: 'include' }).catch(() => null)
          if (res?.ok && active) {
            const j = await res.json()
            const list = Array.isArray(j.data) ? j.data : []
            setPeopleResults(
              list.slice(0, 6).map((item: any) => ({
                id: item.id,
                userId: item.userId || item.id,
                name: item.name || `${item.firstName || ''} ${item.lastName || ''}`.trim() || 'Membre',
                subtitle: item.headline || item.role || 'Membre SmartMatch Nexus',
                avatarUrl: item.avatarUrl,
                profileUrl: `/candidates/${item.id}`,
              }))
            )
          }
        }
      } finally {
        if (active) setSearchingPeople(false)
      }
    }, 280)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [peopleQuery])

  const handleOpenDirectChat = async (recipientId: string) => {
    const res = await fetch('/api/v1/messages/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ recipientId }),
    })
    const d = await res.json().catch(() => null)
    if (res.ok && (d?.conversationId || d?.data?.id)) {
      const convId = d.conversationId || d.data.id
      setActiveConvId(convId)
      setPeopleQuery('')
      const listRes = await fetch('/api/v1/messages/conversations', { credentials: 'include' }).catch(() => null)
      if (listRes?.ok) {
        const lj = await listRes.json()
        if (lj.success && lj.data) setConversations(lj.data)
      }
    }
  }

  const handleQuickInvite = async (recipientId: string, name: string) => {
    const res = await fetch('/api/v1/network/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ recipientId }),
    })
    if (res.ok) {
      setInvitedIds((p) => ({ ...p, [recipientId]: true }))
      setSocialFeedback(`Invitation envoyée à ${name}.`)
    }
  }

  const handleQuickFollow = async (targetId: string, name: string) => {
    const res = await fetch('/api/v1/network/follow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ targetType: 'user', targetId }),
    })
    if (res.ok) {
      setFollowedIds((p) => ({ ...p, [targetId]: true }))
      setSocialFeedback(`Vous suivez désormais ${name}.`)
    }
  }

  // 1. Initialiser les conversations
  useEffect(() => {
    async function init() {
      try {
        setLoading(true)

        // Si on a targetUserId en query param, s'assurer que la conversation existe
        if (targetUserId) {
          const directRes = await fetch('/api/v1/messages/conversations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ recipientId: targetUserId }),
          })
          const directData = await directRes.json()
          if (directData.success && directData.conversationId) {
            setActiveConvId(directData.conversationId)
          }
        }

        // Charger la liste des conversations
        const res = await fetch('/api/v1/messages/conversations', { credentials: 'include' })
        const data = await res.json()
        if (data.success && data.data) {
          setConversations(data.data)
          if (!activeConvId && data.data.length > 0 && !targetUserId) {
            setActiveConvId(data.data[0].id)
          }
        }
      } finally {
        setLoading(false)
      }
    }

    init()
  }, [targetUserId])

  // 2. Charger les messages quand activeConvId change + écouter WebSocket / SSE temps réel
  const loadActiveMessages = useCallback(async () => {
    if (!activeConvId) return
    try {
      const res = await fetch(`/api/v1/messages/conversations/${activeConvId}`, { credentials: 'include' })
      const data = await res.json()
      if (data.success && data.data) {
        setMessages(data.data)
      }
    } catch (err) {
      console.error(err)
    }
  }, [activeConvId])

  const { transport } = useRealtimeEvents(Boolean(activeConvId), (event) => {
    if (event.type === 'message.new') {
      const msgData = event.data as any
      if (msgData.conversationId === activeConvId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msgData.id)) return prev
          return [
            ...prev,
            {
              id: msgData.id,
              senderId: msgData.senderId,
              senderName: msgData.senderName || 'Membre',
              isSelf: false,
              content: msgData.content,
              messageType: msgData.messageType || 'text',
              createdAt: msgData.createdAt || event.timestamp,
              status: 'delivered',
            },
          ]
        })
      } else {
        loadActiveMessages()
      }
    }
  })

  useEffect(() => {
    if (!activeConvId) return
    loadActiveMessages()

    // Polling de secours uniquement si WS/SSE n'est pas actif (ou espacé à 15s)
    const interval = setInterval(loadActiveMessages, transport === 'polling' ? 4000 : 15000)
    return () => clearInterval(interval)
  }, [activeConvId, loadActiveMessages, transport])

  // Scroll en bas
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // 3. Envoyer un message
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inputText.trim() || !activeConvId || sending) return

    const contentToSend = inputText.trim()
    setInputText('')

    try {
      setSending(true)
      const res = await fetch(`/api/v1/messages/conversations/${activeConvId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ content: contentToSend }),
      })
      const data = await res.json()
      if (data.success && data.data) {
        setMessages((prev) => [...prev, data.data])
        // Mettre à jour l'aperçu dans la liste de gauche
        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeConvId ? { ...c, lastMessageText: contentToSend, lastMessageAt: new Date().toISOString() } : c
          )
        )
      }
    } catch (err) {
      console.error(err)
    } finally {
      setSending(false)
    }
  }

  const activeConv = conversations.find((c) => c.id === activeConvId)

  return (
    <div
      style={{
        minHeight: 'calc(100vh - 62px)',
        background: 'var(--bg-primary, #090D16)',
        color: 'var(--text-primary, #F3F4F6)',
        display: 'flex',
        flexDirection: 'column',
        padding: '20px 20px 40px',
      }}
    >
      {/* Top Connected Profile Header */}
      <SocialProfileHeader currentSection="messages" />

      <div
        style={{
          flex: 1,
          display: 'flex',
          maxWidth: '1100px',
          width: '100%',
          margin: '0 auto',
          background: 'var(--bg-surface, #111827)',
          border: '1px solid var(--border-default, rgba(255,255,255,0.08))',
          borderRadius: '18px',
          overflow: 'hidden',
          minHeight: '620px',
          maxHeight: 'calc(100vh - 170px)',
          boxShadow: 'var(--shadow-md)',
        }}
      >
        {/* ==================================================================== */}
        {/* LEFT PANE: Liste des conversations                                    */}
        {/* ==================================================================== */}
        <aside
        style={{
          width: '320px',
          borderRight: '1px solid var(--border-default, rgba(255,255,255,0.08))',
          background: 'var(--bg-surface, #111827)',
          display: 'flex',
          flexDirection: 'column',
          flexShrink: 0,
        }}
      >
        <div style={{ padding: '16px 18px', borderBottom: '1px solid var(--border-subtle, rgba(255,255,255,0.06))' }}>
          <h2 style={{ fontSize: '1.08rem', fontWeight: 800, margin: '0 0 10px', letterSpacing: '-0.02em' }}>
            Messagerie &amp; Contacts
          </h2>
          <input
            type="search"
            value={peopleQuery}
            onChange={(e) => setPeopleQuery(e.target.value)}
            placeholder="Rechercher une personne, ville, métier..."
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '9px 12px',
              borderRadius: '10px',
              border: '1px solid var(--border-default)',
              background: 'var(--bg-tertiary)',
              color: 'var(--text-primary)',
              fontSize: '0.82rem',
              outline: 'none',
            }}
          />
          {socialFeedback && (
            <div style={{ marginTop: '8px', fontSize: '0.75rem', fontWeight: 700, color: '#047857' }}>
              {socialFeedback}
            </div>
          )}
        </div>

        {/* Inline People Discovery & Quick Connect / Follow / Message */}
        {(peopleQuery.trim().length > 0 || conversations.length === 0) && peopleResults.length > 0 && (
          <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-tertiary)' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--accent-warm)', marginBottom: '8px' }}>
              {searchingPeople ? 'Recherche...' : peopleQuery.trim() ? 'Membres trouvés' : 'Personnes à contacter'}
            </div>
            <div style={{ display: 'grid', gap: '8px', maxHeight: '220px', overflowY: 'auto' }}>
              {peopleResults.map((person) => (
                <div key={person.userId} style={{ padding: '9px 10px', borderRadius: '11px', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--text-primary)', marginBottom: '2px' }}>
                    {person.name}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginBottom: '8px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {person.subtitle}
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => handleOpenDirectChat(person.userId)}
                      style={{ padding: '4px 9px', borderRadius: '7px', border: 'none', background: 'var(--text-primary)', color: 'var(--bg-primary)', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Message
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(invitedIds[person.userId])}
                      onClick={() => handleQuickInvite(person.userId, person.name)}
                      style={{ padding: '4px 9px', borderRadius: '7px', border: '1px solid var(--border-default)', background: 'var(--bg-tertiary)', color: 'var(--text-primary)', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      {invitedIds[person.userId] ? 'Invité ✓' : 'Connecter'}
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(followedIds[person.userId])}
                      onClick={() => handleQuickFollow(person.userId, person.name)}
                      style={{ padding: '4px 9px', borderRadius: '7px', border: '1px solid var(--border-default)', background: 'transparent', color: 'var(--accent-warm)', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      {followedIds[person.userId] ? 'Suivi ✓' : '+ Suivre'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
          {loading ? (
            <p style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              Chargement des échanges...
            </p>
          ) : conversations.length === 0 ? (
            <div style={{ padding: '30px 20px', textAlign: 'center' }}>
              <span style={{ fontSize: '2rem', display: 'block', marginBottom: '8px' }}>💬</span>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0 0 12px' }}>
                Aucune conversation active pour le moment.
              </p>
              <Link
                href="/network"
                style={{
                  fontSize: '0.78rem',
                  color: 'var(--cyan, var(--accent-warm))',
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                Explorer le Réseau →
              </Link>
            </div>
          ) : (
            conversations.map((c) => {
              const isActive = c.id === activeConvId
              return (
                <button
                  key={c.id}
                  onClick={() => setActiveConvId(c.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '14px 16px',
                    border: 'none',
                    borderBottom: '1px solid var(--border-subtle, rgba(255,255,255,0.04))',
                    background: isActive ? 'rgba(180, 83, 9, 0.08)' : 'transparent',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'background 0.2s',
                    width: '100%',
                  }}
                >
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
                      flexShrink: 0,
                    }}
                  >
                    {c.title ? c.title.charAt(0).toUpperCase() : 'U'}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <span
                        style={{
                          fontSize: '0.86rem',
                          fontWeight: isActive ? 800 : 700,
                          color: isActive ? 'var(--cyan, var(--accent-warm))' : 'var(--text-primary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {c.title}
                      </span>
                      {c.lastMessageAt && (
                        <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                          {new Date(c.lastMessageAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      )}
                    </div>
                    <p
                      style={{
                        fontSize: '0.76rem',
                        color: 'var(--text-secondary)',
                        margin: '2px 0 0',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {c.lastMessageText || 'Discussion démarrée'}
                    </p>
                  </div>
                </button>
              )
            })
          )}
        </div>
      </aside>

      {/* ==================================================================== */}
      {/* RIGHT PANE: Fil de discussion & Messagerie active                    */}
      {/* ==================================================================== */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', background: 'var(--bg-primary, #090D16)' }}>
        {activeConvId ? (
          <>
            {/* Conversation Header */}
            <header
              style={{
                height: '60px',
                padding: '0 24px',
                borderBottom: '1px solid var(--border-default, rgba(255,255,255,0.08))',
                background: 'var(--bg-surface, #111827)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                    color: '#030712',
                    fontSize: '0.85rem',
                    fontWeight: 900,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {activeConv?.title ? activeConv.title.charAt(0).toUpperCase() : 'U'}
                </div>
                <div>
                  <h3 style={{ fontSize: '0.92rem', fontWeight: 800, margin: 0 }}>
                    {activeConv?.title || 'Conversation'}
                  </h3>
                  <span style={{ fontSize: '0.7rem', color: 'var(--cyan, var(--accent-warm))' }}>● En ligne & Sécurisé</span>
                </div>
              </div>
            </header>

            {/* Messages Stream */}
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '24px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              {messages.length === 0 ? (
                <div style={{ margin: 'auto', textAlign: 'center', color: 'var(--text-muted)' }}>
                  <p style={{ fontSize: '0.88rem' }}>Aucun message échangé pour le moment.</p>
                  <span style={{ fontSize: '0.78rem' }}>Envoyez un message pour initier la conversation.</span>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: m.isSelf ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <div
                      style={{
                        maxWidth: '68%',
                        padding: '10px 16px',
                        borderRadius: m.isSelf ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                        background: m.isSelf
                          ? 'linear-gradient(135deg, rgba(180, 83, 9, 0.2) 0%, rgba(180, 83, 9, 0.25) 100%)'
                          : 'var(--bg-surface, #111827)',
                        border: m.isSelf
                          ? '1px solid rgba(180, 83, 9, 0.35)'
                          : '1px solid var(--border-default, rgba(255,255,255,0.08))',
                        color: 'var(--text-primary)',
                        fontSize: '0.88rem',
                        lineHeight: 1.5,
                        wordBreak: 'break-word',
                      }}
                    >
                      {m.content}
                    </div>
                    <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '4px', padding: '0 4px' }}>
                      {new Date(m.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Message Input Box */}
            <form
              onSubmit={handleSendMessage}
              style={{
                padding: '16px 24px',
                borderTop: '1px solid var(--border-default, rgba(255,255,255,0.08))',
                background: 'var(--bg-surface, #111827)',
                display: 'flex',
                gap: '12px',
                alignItems: 'center',
              }}
            >
              <input
                type="text"
                placeholder="Rédigez votre message (Entrée pour envoyer)..."
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                style={{
                  flex: 1,
                  padding: '12px 18px',
                  borderRadius: '12px',
                  border: '1px solid var(--border-default, rgba(255,255,255,0.1))',
                  background: 'var(--bg-tertiary, #1F2937)',
                  color: 'var(--text-primary)',
                  fontSize: '0.88rem',
                  outline: 'none',
                }}
              />
              <button
                type="submit"
                disabled={sending || !inputText.trim()}
                style={{
                  padding: '12px 24px',
                  borderRadius: '12px',
                  background: 'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
                  color: '#030712',
                  fontSize: '0.86rem',
                  fontWeight: 900,
                  border: 'none',
                  cursor: sending || !inputText.trim() ? 'not-allowed' : 'pointer',
                  opacity: sending || !inputText.trim() ? 0.6 : 1,
                }}
              >
                {sending ? '...' : 'Envoyer'}
              </button>
            </form>
          </>
        ) : (
          <div style={{ margin: 'auto', textAlign: 'center', color: 'var(--text-muted)' }}>
            <span style={{ fontSize: '3rem', display: 'block', marginBottom: '12px' }}>🔒</span>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: '0 0 6px' }}>
              Messagerie Souveraine SmartMatch Nexus
            </h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Sélectionnez une discussion existante ou lancez un échange depuis le réseau.
            </p>
          </div>
        )}
      </main>
      </div>
    </div>
  )
}

export default function MessagesPage() {
  return (
    <Suspense
      fallback={
        <div style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)' }}>
          Chargement de la messagerie...
        </div>
      }
    >
      <MessagesContent />
    </Suspense>
  )
}
