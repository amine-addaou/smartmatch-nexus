// ==============================================================================
// SmartMatch Nexus — Service de Recherche Web en Direct
// Recherche autonome, gratuite et en temps réel sur internet (sans quota/clé requise)
// ==============================================================================

import { logger } from '../lib/logger.js'

const searchLogger = logger.child({ module: 'web-search' })

export interface WebSearchResult {
  title: string
  snippet: string
  url?: string | undefined
}

/**
 * Nettoie les balises HTML et décode les entités HTML courantes
 */
function cleanHtml(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Recherche sur internet en temps réel via DuckDuckGo HTML
 */
export async function searchTheWeb(query: string, maxResults = 4): Promise<WebSearchResult[]> {
  const cleanQuery = query.trim().slice(0, 200)
  if (!cleanQuery) return []

  try {
    searchLogger.info({ query: cleanQuery }, 'Lancement de la recherche web en direct')

    const searchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(cleanQuery)}`
    const res = await fetch(searchUrl, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7',
      },
      signal: AbortSignal.timeout(4500),
    })

    if (!res.ok) {
      searchLogger.warn({ status: res.status }, 'Réponse non-OK du moteur de recherche')
      return []
    }

    const html = await res.text()
    const results: WebSearchResult[] = []

    // Extraction des blocs de résultats
    const resultBlocks = html.split(/class="result\s+results_links/g).slice(1)

    for (const block of resultBlocks.slice(0, maxResults * 2)) {
      if (results.length >= maxResults) break

      // Titre
      const titleMatch = block.match(/class="result__title"[^>]*>[\s\S]*?<a[^>]*class="result__url"[^>]*>([\s\S]*?)<\/a>/) ||
                         block.match(/class="result__title"[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/)
      // Snippet
      const snippetMatch = block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/) ||
                           block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/div>/)
      // URL
      const urlMatch = block.match(/class="result__url"[^>]*href="([^"]+)"/) ||
                       block.match(/href="([^"]+)"/)

      const title = titleMatch ? cleanHtml(titleMatch[1] ?? '') : ''
      const snippet = snippetMatch ? cleanHtml(snippetMatch[1] ?? '') : ''
      let rawUrl = urlMatch ? (urlMatch[1] ?? '') : ''

      // DuckDuckGo encapsule parfois l'URL dans /l/?uddg=...
      if (rawUrl.includes('uddg=')) {
        try {
          const match = rawUrl.match(/uddg=([^&]+)/)
          if (match && match[1]) {
            rawUrl = decodeURIComponent(match[1])
          }
        } catch {}
      }

      if (title && snippet && snippet.length > 20) {
        results.push({
          title,
          snippet,
          url: rawUrl.startsWith('http') ? rawUrl : undefined,
        })
      }
    }

    searchLogger.info({ count: results.length }, 'Résultats web trouvés et indexés')
    return results
  } catch (err: any) {
    searchLogger.warn({ err: err.message }, 'Erreur ou timeout lors de la recherche web')
    return []
  }
}

/**
 * Détermine si le message de l'utilisateur nécessite une recherche web en direct
 */
export function shouldPerformWebSearch(message: string): boolean {
  const m = message.toLowerCase()
  const searchTriggers = [
    'cherche', 'trouve', 'recherche', 'actualit', 'derni', 'nouvelle', '2025', '2026',
    'salaire', 'rémunération', 'tjm', 'combien gagne', 'taux', 'marché', 'recrut',
    'qui est', 'qu\'est ce que', 'entreprise', 'startup', 'grand groupe', 'offre',
    'certification', 'cisco', 'isc2', 'comptia', 'cyber', 'google', 'aws', 'azure',
    'maroc', 'france', 'paris', 'casablanca', 'rabat', 'fès', 'québec', 'suisse'
  ]

  return searchTriggers.some((trigger) => m.includes(trigger))
}

