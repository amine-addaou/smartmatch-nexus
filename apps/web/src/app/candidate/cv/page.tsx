'use client'

// ==============================================================================
// SmartMatch Nexus — Candidate CV Upload & Verification Page (/candidate/cv)
// Features: Drag & Drop, Magic Bytes verification, Live Progress Checklist,
// Extracted Data Inspection with Human Validation & AI Confidence Scoring
// ==============================================================================

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useTranslation } from '@/lib/i18n'

export default function CandidateCVPage() {
  const { t } = useTranslation()
  const [documents, setDocuments] = useState<any[]>([])
  const [selectedDoc, setSelectedDoc] = useState<any | null>(null)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [validating, setValidating] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<number>(0)
  const [progressStep, setProgressStep] = useState<string>('')
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const loadDocuments = async () => {
    try {
      const res = await fetch('/api/v1/candidates/me/documents', { credentials: 'include' })
      if (res.ok) {
        const data = await res.json()
        if (data.success) {
          setDocuments(data.data || [])
          if (data.data?.length > 0 && !selectedDoc) {
            loadDocumentDetails(data.data[0].id)
          }
        }
      }
    } catch (err) {
      console.error('Erreur chargement documents:', err)
    } finally {
      setLoading(false)
    }
  }

  const loadDocumentDetails = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/candidates/me/documents/${id}`, { credentials: 'include' })
      if (res.ok) {
        const data = await res.json()
        if (data.success) {
          setSelectedDoc(data.data)
        }
      }
    } catch (err) {
      console.error('Erreur détails document:', err)
    }
  }

  useEffect(() => {
    loadDocuments()
  }, [])

  const processFile = async (file: File) => {
    if (!file) return

    // Quick client-side size check (10MB limit)
    if (file.size > 10 * 1024 * 1024) {
      setErrorMessage(t('errors.file_too_large'))
      return
    }

    setUploading(true)
    setErrorMessage(null)
    setStatusMessage(null)
    setUploadProgress(15)
    setProgressStep('Téléversement du fichier sécurisé...')

    const formData = new FormData()
    formData.append('file', file)

    try {
      setUploadProgress(40)
      setProgressStep('Vérification binaire Magic Bytes & Hachage SHA-256...')

      const res = await fetch('/api/v1/candidates/me/documents', {
        method: 'POST',
        body: formData,
        credentials: 'include',
      })

      setUploadProgress(70)
      setProgressStep('Extraction sémantique & Structuration LLM...')

      const data = await res.json()

      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || t('errors.upload_failed'))
      }

      setUploadProgress(100)
      setProgressStep('Analyse terminée avec succès !')
      setStatusMessage(t('cv.status_success'))

      await loadDocuments()

      // Automatically inspect newly uploaded doc
      if (data.data?.document?.id) {
        setTimeout(() => loadDocumentDetails(data.data.document.id), 1200)
      }
    } catch (err: any) {
      setErrorMessage(err.message || t('errors.upload_failed'))
    } finally {
      setUploading(false)
      setTimeout(() => {
        setUploadProgress(0)
        setProgressStep('')
      }, 2500)
    }
  }

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) processFile(file)
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) processFile(file)
  }

  const handleValidateDocument = async () => {
    if (!selectedDoc) return
    setValidating(true)
    setErrorMessage(null)

    try {
      const res = await fetch(`/api/v1/candidates/me/documents/${selectedDoc.id}/validate`, {
        method: 'POST',
        credentials: 'include',
      })

      const data = await res.json()

      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Erreur lors de la validation')
      }

      setStatusMessage('✓ Compétences et expériences validées ! Votre profil a été enrichi.')
      await loadDocumentDetails(selectedDoc.id)
      await loadDocuments()
    } catch (err: any) {
      setErrorMessage(err.message || 'Erreur de validation')
    } finally {
      setValidating(false)
    }
  }

  const extracted = selectedDoc?.extractedData

  return (
    <div className="container" style={{ padding: '40px 0 80px', maxWidth: '1080px' }}>
      {/* Navigation & Header */}
      <div style={{ marginBottom: '32px' }}>
        <Link
          href="/candidate"
          style={{
            color: 'var(--text-secondary)',
            fontSize: '0.88rem',
            textDecoration: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            marginBottom: '10px',
          }}
        >
          ← {t('common.back')} {t('nav.candidate')}
        </Link>
        <h1 style={{ fontSize: '2.4rem', fontWeight: 900, color: 'var(--text-primary)', marginBottom: '8px' }}>
          {t('cv.title')}
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '1rem', lineHeight: 1.6 }}>
          {t('cv.subtitle')}
        </p>
      </div>

      {/* Notification banners */}
      {statusMessage && (
        <div
          style={{
            padding: '14px 20px',
            backgroundColor: 'rgba(52, 211, 153, 0.12)',
            color: '#34D399',
            borderRadius: '12px',
            border: '1px solid rgba(52, 211, 153, 0.3)',
            marginBottom: '24px',
            fontWeight: 600,
            fontSize: '0.92rem',
          }}
        >
          {statusMessage}
        </div>
      )}

      {errorMessage && (
        <div
          style={{
            padding: '14px 20px',
            backgroundColor: 'rgba(248, 113, 113, 0.12)',
            color: '#F87171',
            borderRadius: '12px',
            border: '1px solid rgba(248, 113, 113, 0.3)',
            marginBottom: '24px',
            fontWeight: 600,
            fontSize: '0.92rem',
          }}
        >
          {errorMessage}
        </div>
      )}

      {/* Drag & Drop Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        style={{
          border: dragOver ? '2px dashed var(--cyan)' : '2px dashed var(--border-default)',
          background: dragOver ? 'var(--cyan-dim)' : 'var(--bg-secondary)',
          boxShadow: dragOver ? '0 0 30px rgba(180, 83, 9, 0.2)' : 'none',
          padding: '48px 24px',
          textAlign: 'center',
          borderRadius: '20px',
          marginBottom: '40px',
          cursor: uploading ? 'wait' : 'pointer',
          transition: 'all 0.25s ease',
        }}
      >
        <div style={{ fontSize: '3rem', marginBottom: '12px' }}>📁</div>
        <h3 style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
          {t('cv.drop_zone_title')}
        </h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '20px' }}>
          {t('cv.accepted_formats')} • {t('cv.max_size')}
        </p>

        <button
          type="button"
          disabled={uploading}
          className="btn btn-primary"
          style={{ padding: '12px 28px', fontSize: '0.92rem', fontWeight: 700 }}
        >
          {uploading ? t('common.loading') : t('cv.drop_zone_sub')}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.txt"
          onChange={handleFileInputChange}
          disabled={uploading}
          style={{ display: 'none' }}
        />

        {/* Live Upload Progress */}
        {uploadProgress > 0 && (
          <div style={{ maxWidth: '420px', margin: '24px auto 0', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--cyan)', marginBottom: '6px', fontWeight: 600 }}>
              <span>{progressStep}</span>
              <span>{uploadProgress}%</span>
            </div>
            <div style={{ height: '6px', borderRadius: '3px', background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${uploadProgress}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, var(--cyan) 0%, var(--violet) 100%)',
                  transition: 'width 0.3s ease',
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Documents & Extraction Review Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '28px' }}>
        {/* Document History Column */}
        <div className="glass-panel" style={{ padding: '28px', borderRadius: '20px', background: 'var(--bg-secondary)' }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '20px', color: 'var(--text-primary)' }}>
            Historique des Fichiers
          </h2>

          {documents.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              Aucun document téléversé. Déposez votre premier CV ci-dessus.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {documents.map((doc) => {
                const isSelected = selectedDoc?.id === doc.id
                return (
                  <div
                    key={doc.id}
                    onClick={() => loadDocumentDetails(doc.id)}
                    style={{
                      padding: '16px',
                      borderRadius: '14px',
                      cursor: 'pointer',
                      border: isSelected ? '1px solid var(--cyan)' : '1px solid var(--border-subtle)',
                      background: isSelected ? 'var(--cyan-dim)' : 'var(--bg-tertiary)',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <strong style={{ fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                        {doc.originalFilename}
                      </strong>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '8px',
                          background: doc.status === 'validated' ? 'rgba(52, 211, 153, 0.15)' : 'rgba(180, 83, 9, 0.15)',
                          color: doc.status === 'validated' ? '#34D399' : 'var(--violet)',
                        }}
                      >
                        {doc.status}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      {(doc.fileSizeBytes / 1024).toFixed(1)} Ko • {new Date(doc.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Extracted Data Inspection Column */}
        <div className="glass-panel" style={{ padding: '28px', borderRadius: '20px', background: 'var(--bg-secondary)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                {t('cv.validation_section_title')}
              </h2>
              {extracted?.confidence?.overall && (
                <div style={{ fontSize: '0.78rem', color: 'var(--cyan)', fontWeight: 700, marginTop: '2px' }}>
                  {t('cv.confidence_label')} : {Math.round(extracted.confidence.overall * 100)}%
                </div>
              )}
            </div>

            {selectedDoc?.status === 'pending_review' && (
              <button
                type="button"
                onClick={handleValidateDocument}
                disabled={validating}
                className="btn btn-primary"
                style={{ fontSize: '0.85rem', padding: '8px 16px' }}
              >
                {validating ? t('cv.validating') : t('cv.validate_button')}
              </button>
            )}

            {selectedDoc?.status === 'validated' && (
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: '10px',
                  background: 'rgba(52, 211, 153, 0.15)',
                  color: '#34D399',
                }}
              >
                ✓ Validé par vous
              </span>
            )}
          </div>

          {!selectedDoc ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              Sélectionnez un document dans la colonne de gauche pour afficher l'analyse.
            </p>
          ) : !extracted ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-secondary)' }}>
              {selectedDoc.status === 'processing'
                ? 'Traitement en cours par l\'infrastructure IA souveraine...'
                : 'Aucune donnée extraite disponible pour ce document.'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {/* Ambiguities check */}
              {extracted.ambiguousFields?.length > 0 && (
                <div
                  style={{
                    padding: '14px',
                    borderRadius: '12px',
                    background: 'rgba(251, 191, 36, 0.08)',
                    border: '1px solid rgba(251, 191, 36, 0.25)',
                    color: '#FBBF24',
                    fontSize: '0.85rem',
                  }}
                >
                  <strong>Points d'attention détectés par l'IA :</strong>
                  <ul style={{ marginLeft: '20px', marginTop: '6px' }}>
                    {extracted.ambiguousFields.map((amb: string, i: number) => (
                      <li key={i}>{amb}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Identity summary */}
              {(extracted.firstName || extracted.lastName || extracted.email) && (
                <div style={{ padding: '16px', borderRadius: '12px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                    Identité & Coordonnées (Protégées par Mode Ghost)
                  </div>
                  <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.98rem' }}>
                    {[extracted.firstName, extracted.lastName].filter(Boolean).join(' ') || 'Non spécifié'}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    {extracted.email} {extracted.phone ? `• ${extracted.phone}` : ''}
                  </div>
                </div>
              )}

              {/* Skills */}
              <div>
                <h4 style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: '10px', color: 'var(--cyan)' }}>
                  {t('cv.skills_extracted')} ({extracted.skills?.length || 0})
                </h4>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {extracted.skills?.map((sk: any, i: number) => (
                    <span
                      key={i}
                      className="badge"
                      style={{
                        fontSize: '0.78rem',
                        padding: '4px 10px',
                        background: 'rgba(180, 83, 9, 0.08)',
                        color: 'var(--text-primary)',
                        border: '1px solid rgba(180, 83, 9, 0.2)',
                      }}
                    >
                      {sk.name} {sk.level ? `(${sk.level})` : ''}
                    </span>
                  ))}
                </div>
              </div>

              {/* Experiences */}
              <div>
                <h4 style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: '10px', color: 'var(--violet)' }}>
                  {t('cv.experiences_extracted')} ({extracted.experiences?.length || 0})
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {extracted.experiences?.map((exp: any, i: number) => (
                    <div
                      key={i}
                      style={{
                        padding: '14px',
                        background: 'var(--bg-tertiary)',
                        borderRadius: '12px',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <strong style={{ fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                        {exp.title}
                      </strong>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        {exp.company} • {exp.startDate} - {exp.endDate || 'Présent'}
                      </div>
                      {exp.description && (
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '6px', lineHeight: 1.5 }}>
                          {exp.description}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
