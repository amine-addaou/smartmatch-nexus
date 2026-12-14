// Script pour retraiter les documents CV en extraction_failed
// Usage: node src/reprocess_cv.js [documentId]
import { getDatabase, candidateDocuments } from '@smartmatch/database'
import { processCVDocument } from './services/queue.js'
import { eq, or } from 'drizzle-orm'

// Initialize DB
process.env['NODE_ENV'] = process.env['NODE_ENV'] || 'development'

async function reprocessFailedDocuments() {
  console.log('🔄 Retraitement des documents CV échoués...')
  const db = getDatabase()
  
  // Trouver tous les docs en extraction_failed ou le doc spécifique passé en argument
  const docIdArg = process.argv[2]
  let failedDocs
  if (docIdArg) {
    failedDocs = await db
      .select({ id: candidateDocuments.id, filename: candidateDocuments.originalFilename, path: candidateDocuments.storagePath })
      .from(candidateDocuments)
      .where(eq(candidateDocuments.id, docIdArg))
  } else {
    failedDocs = await db
      .select({ id: candidateDocuments.id, filename: candidateDocuments.originalFilename, path: candidateDocuments.storagePath })
      .from(candidateDocuments)
      .where(or(eq(candidateDocuments.status, 'extraction_failed'), eq(candidateDocuments.status, 'pending_review')))
  }
  
  console.log(`📋 ${failedDocs.length} document(s) à retraiter:`)
  failedDocs.forEach(d => console.log(`  - ${d.id} | ${d.filename} | ${d.path}`))
  
  // Retraiter chaque document
  for (const doc of failedDocs) {
    console.log(`\n🔍 Traitement de: ${doc.filename} (${doc.id})`)
    try {
      await processCVDocument(doc.id)
      
      // Vérifier le résultat
      const [updated] = await db
        .select({ status: candidateDocuments.status, extractedAt: candidateDocuments.extractedAt })
        .from(candidateDocuments)
        .where(eq(candidateDocuments.id, doc.id))
        .limit(1)
      
      if (updated.status === 'pending_review') {
        console.log(`✅ Succès! Status: ${updated.status}`)
      } else {
        console.log(`❌ Toujours échoué: ${updated.status}`)
      }
    } catch (err) {
      console.error(`❌ Erreur: ${err.message}`)
    }
  }
  
  console.log('\n✅ Retraitement terminé')
  process.exit(0)
}

reprocessFailedDocuments().catch(err => {
  console.error('Fatal error:', err)
  process.exit(1)
})

