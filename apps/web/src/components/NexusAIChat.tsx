'use client'

// ==============================================================================
// SmartMatch Nexus — Flagship Editorial Nexus AI Assistant
// Theme-Aware (Light & Dark) • Powered by Groq & Gemini + DuckDuckGo Web RAG
// ==============================================================================

import { useState, useRef, useEffect } from 'react'

function cleanContent(text: string): string {
  return text
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/<\/?(?:div|span|p|table|thead|tbody|tr|th|td|section|article|header|footer)[^>]*>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
}

function renderInlineSpans(text: string) {
  const parts = text.split(/(\*\*.*?\*\*|`.*?`)/g)
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} style={{ color: 'var(--text-primary)', fontWeight: 700 }}>
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          style={{
            background: 'var(--accent-soft)',
            color: 'var(--accent-warm)',
            padding: '1px 6px',
            borderRadius: '5px',
            fontSize: '0.8rem',
            fontFamily: 'monospace',
          }}
        >
          {part.slice(1, -1)}
        </code>
      )
    }
    return part
  })
}

function FormattedAIChatMessage({ content, isUser }: { content: string; isUser: boolean }) {
  if (isUser) {
    return <span>{content}</span>
  }

  const cleaned = cleanContent(content)
  const lines = cleaned.split('\n')
  const elements: JSX.Element[] = []
  let listItems: string[] = []

  const flushList = () => {
    if (listItems.length > 0) {
      elements.push(
        <ul key={`list-${elements.length}`} style={{ margin: '4px 0 8px', paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {listItems.map((item, idx) => (
            <li key={idx} style={{ fontSize: '0.86rem', lineHeight: 1.5, color: 'var(--text-secondary)' }}>
              {renderInlineSpans(item)}
            </li>
          ))}
        </ul>
      )
      listItems = []
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = (lines[i] || '').trim()
    if (!line) {
      flushList()
      continue
    }
    if (/^\|?[\s-:]+\|[\s-:]+\|?$/.test(line)) continue

    if (line.startsWith('### ') || line.startsWith('## ') || line.startsWith('# ')) {
      flushList()
      const title = line.replace(/^#+\s*/, '')
      elements.push(
        <div key={`h-${i}`} style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--accent-warm)', margin: '8px 0 4px' }}>
          {renderInlineSpans(title)}
        </div>
      )
      continue
    }

    if (line.startsWith('- ') || line.startsWith('* ') || line.startsWith('• ')) {
      listItems.push(line.replace(/^[-*•]\s+/, ''))
      continue
    }

    if (/^\d+\.\s+/.test(line)) {
      flushList()
      const numMatch = line.match(/^(\d+)\.\s+(.*)/)
      elements.push(
        <div key={`num-${i}`} style={{ display: 'flex', gap: '8px', margin: '3px 0', alignItems: 'baseline' }}>
          <span
            style={{
              fontSize: '0.7rem',
              fontWeight: 800,
              background: 'var(--accent-soft)',
              color: 'var(--accent-warm)',
              borderRadius: '5px',
              padding: '1px 6px',
              flexShrink: 0,
            }}
          >
            {numMatch ? numMatch[1] : '•'}
          </span>
          <span style={{ fontSize: '0.86rem', lineHeight: 1.5, color: 'var(--text-secondary)' }}>
            {renderInlineSpans(numMatch && numMatch[2] ? numMatch[2] : line)}
          </span>
        </div>
      )
      continue
    }

    flushList()
    elements.push(
      <p key={`p-${i}`} style={{ margin: '3px 0 6px', fontSize: '0.86rem', lineHeight: 1.55, color: 'var(--text-secondary)' }}>
        {renderInlineSpans(line)}
      </p>
    )
  }

  flushList()
  return <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>{elements}</div>
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  time: string
  provider?: string
  model?: string
  latencyMs?: number
  webSearchPerformed?: boolean
  sources?: Array<{ title: string; url?: string }>
}

interface NexusAIChatProps {
  mode?: 'candidate_coach' | 'recruiter_copilot' | 'general'
  candidateName?: string
  recruiterCompany?: string
}

export function NexusAIChat({
  mode = 'candidate_coach',
  candidateName,
  recruiterCompany,
}: NexusAIChatProps) {
  const buildWelcomeMessage = (): ChatMessage => ({
    id: 'init-1',
    role: 'assistant',
    content:
      mode === 'recruiter_copilot'
        ? `Bonjour${recruiterCompany ? ` (${recruiterCompany})` : ''} ! Je suis votre **Assistant Recruteur Nexus**. Demandez-moi de rédiger une fiche de poste, préparer une grille d'entretien ou comparer des critères techniques.`
        : `Bonjour${candidateName ? ` ${candidateName}` : ''} ! Je suis votre **Assistant Carrière Nexus**. Je peux optimiser votre CV, simuler un entretien STAR, analyser le marché ou répondre à vos questions en direct.`,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  })

  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([buildWelcomeMessage()])
  const [inputValue, setInputValue] = useState('')
  const [loading, setLoading] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
      inputRef.current?.focus()
    }
  }, [messages, isOpen])

  const suggestedPrompts =
    mode === 'recruiter_copilot'
      ? [
          'Rédige une fiche de poste Lead Full-Stack TypeScript',
          'Crée 5 questions d’entretien technique sans biais',
          'Quelles sont les tendances salaires Tech au Maroc en 2026 ?',
        ]
      : [
          'Comment améliorer mon CV pour passer les filtres recruteurs ?',
          'Simule un entretien technique avec la méthode STAR',
          'Quels sont les métiers Tech & IA les plus recherchés en 2026 ?',
        ]

  const handleSend = async (textToSend?: string) => {
    const text = (textToSend || inputValue).trim()
    if (!text || loading) return

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }

    const nextHistory = [...messages, userMsg]
    setMessages(nextHistory)
    setInputValue('')
    setLoading(true)
    const t0 = Date.now()

    try {
      const res = await fetch('/api/v1/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          messages: nextHistory.slice(-12).map((m) => ({ role: m.role, content: m.content })),
          mode,
        }),
      })

      const data = await res.json()
      const elapsed = Date.now() - t0

      if (res.ok && data.success && data.data?.message) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: data.data.message,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            provider: data.data.provider,
            model: data.data.model,
            latencyMs: elapsed,
            webSearchPerformed: data.data.webSearchPerformed,
            sources: data.data.sources,
          },
        ])
      } else {
        throw new Error(data.error?.message || 'Erreur réponse IA')
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-err-${Date.now()}`,
          role: 'assistant',
          content:
            "Le service IA met un instant à répondre (vérifiez que l'API locale est démarrée). Réessayez votre question dans quelques secondes.",
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      {/* Editorial Floating Trigger Button */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Ouvrir l'Assistant IA SmartMatch Nexus"
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 900,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '10px',
            padding: '12px 18px',
            borderRadius: '999px',
            background: 'var(--text-primary)',
            color: 'var(--bg-primary)',
            border: '1px solid var(--border-strong)',
            boxShadow: 'var(--shadow-lg)',
            cursor: 'pointer',
            fontSize: '0.86rem',
            fontWeight: 700,
            transition: 'transform 0.2s ease, opacity 0.2s ease',
          }}
        >
          <span
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: '#10B981',
              boxShadow: '0 0 0 4px rgba(16, 185, 129, 0.25)',
            }}
          />
          <span>Assistant Carrière</span>
        </button>
      )}

      {/* Editorial Chat Drawer */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="Assistant IA SmartMatch Nexus"
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            width: '410px',
            maxWidth: 'calc(100vw - 24px)',
            height: '590px',
            maxHeight: 'calc(100vh - 96px)',
            zIndex: 950,
            borderRadius: '22px',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-strong)',
            boxShadow: 'var(--shadow-xl)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: '16px 18px',
              borderBottom: '1px solid var(--border-subtle)',
              background: 'var(--bg-tertiary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10B981' }} />
                <span style={{ fontWeight: 800, fontSize: '0.94rem', color: 'var(--text-primary)' }}>
                  Assistant Carrière Nexus
                </span>
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                Accompagnement intelligent &middot; Réponses instantanées
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={() => setMessages([buildWelcomeMessage()])}
                title="Nouvelle conversation"
                style={{
                  padding: '5px 9px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-default)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-secondary)',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Effacer
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Fermer l'assistant IA"
                style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-default)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                ✕
              </button>
            </div>
          </div>

          {/* Messages Feed */}
          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            {messages.map((msg) => {
              const isUser = msg.role === 'user'
              return (
                <div
                  key={msg.id}
                  style={{
                    alignSelf: isUser ? 'flex-end' : 'flex-start',
                    maxWidth: '88%',
                    padding: '11px 14px',
                    borderRadius: isUser ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                    background: isUser ? 'var(--text-primary)' : 'var(--bg-tertiary)',
                    color: isUser ? 'var(--bg-primary)' : 'var(--text-primary)',
                    border: isUser ? 'none' : '1px solid var(--border-subtle)',
                    fontSize: '0.86rem',
                    lineHeight: 1.5,
                  }}
                >
                  <FormattedAIChatMessage content={msg.content} isUser={isUser} />

                  {!isUser && msg.sources && msg.sources.length > 0 && (
                    <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {msg.sources.slice(0, 3).map((s, idx) =>
                        s.url ? (
                          <a
                            key={idx}
                            href={s.url}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              fontSize: '0.7rem',
                              color: 'var(--accent-warm)',
                              textDecoration: 'none',
                              background: 'var(--accent-soft)',
                              padding: '2px 8px',
                              borderRadius: '6px',
                              fontWeight: 600,
                            }}
                          >
                            Source {idx + 1}
                          </a>
                        ) : null
                      )}
                    </div>
                  )}

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '8px',
                      marginTop: '6px',
                      fontSize: '0.66rem',
                      opacity: 0.72,
                    }}
                  >
                    <span>{msg.time}</span>
                    {!isUser && msg.latencyMs && (
                      <span>
                        SmartMatch &middot; {(msg.latencyMs / 1000).toFixed(1)}s
                      </span>
                    )}
                  </div>
                </div>
              )
            })}

            {loading && (
              <div
                style={{
                  alignSelf: 'flex-start',
                  padding: '10px 14px',
                  borderRadius: '14px',
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '0.8rem',
                  color: 'var(--text-muted)',
                }}
              >
                Réflexion en cours...
              </div>
            )}

            {/* Quick Suggested Prompts on Fresh Chat */}
            {messages.length <= 1 && !loading && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Suggestions rapides
                </span>
                {suggestedPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleSend(prompt)}
                    style={{
                      textAlign: 'left',
                      padding: '9px 12px',
                      borderRadius: '11px',
                      border: '1px solid var(--border-default)',
                      background: 'var(--bg-primary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.8rem',
                      fontWeight: 500,
                      cursor: 'pointer',
                    }}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleSend()
            }}
            style={{
              padding: '12px 14px',
              borderTop: '1px solid var(--border-subtle)',
              background: 'var(--bg-tertiary)',
              display: 'flex',
              gap: '8px',
            }}
          >
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Posez votre question carrière ou recrutement..."
              disabled={loading}
              style={{
                flex: 1,
                padding: '10px 13px',
                borderRadius: '11px',
                border: '1px solid var(--border-default)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontSize: '0.86rem',
                outline: 'none',
              }}
            />
            <button
              type="submit"
              disabled={loading || !inputValue.trim()}
              style={{
                padding: '10px 16px',
                borderRadius: '11px',
                border: 'none',
                background: 'var(--text-primary)',
                color: 'var(--bg-primary)',
                fontWeight: 700,
                fontSize: '0.84rem',
                cursor: loading || !inputValue.trim() ? 'not-allowed' : 'pointer',
                opacity: loading || !inputValue.trim() ? 0.5 : 1,
              }}
            >
              Envoyer
            </button>
          </form>
        </div>
      )}
    </>
  )
}
