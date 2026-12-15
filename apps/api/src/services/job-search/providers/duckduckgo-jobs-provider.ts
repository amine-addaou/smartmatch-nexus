// ==============================================================================
// SmartMatch Nexus — Live Fresh Recruitment Feed Provider (Maroc & International)
// Fetches ONLY recent recruitment offers (when:30d) matching the exact query & city,
// filtering out outdated years (2020-2024) and non-recruitment press articles.
// ==============================================================================

import type {
  JobSearchProvider,
  JobSearchParams,
  JobSearchProviderResult,
  UnifiedJobOffer,
  JobContractType,
  JobWorkMode,
} from '../types.js'

const MOROCCO_CITIES: Array<[string, string]> = [
  ['fes', 'Fès, Maroc'],
  ['meknes', 'Meknès, Maroc'],
  ['casablanca', 'Casablanca, Maroc'],
  ['rabat', 'Rabat, Maroc'],
  ['sale', 'Salé, Maroc'],
  ['tanger', 'Tanger, Maroc'],
  ['marrakech', 'Marrakech, Maroc'],
  ['agadir', 'Agadir, Maroc'],
  ['oujda', 'Oujda, Maroc'],
  ['kenitra', 'Kénitra, Maroc'],
  ['tetouan', 'Tétouan, Maroc'],
  ['mohammedia', 'Mohammedia, Maroc'],
]

const RECRUITMENT_SIGNAL =
  /recrut|offre|emploi|poste|cdi|cdd|stage|pfe|alternance|candidat|concours|dreamjob|rekrute|alwadifa|emploi\.ma|carriere|embauche|profils?|hiring|engineer|developer|developpeur/i

const OUTDATED_YEAR_REGEX = /\b(2019|2020|2021|2022|2023|2024)\b/
const MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000 // 90 days max

function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

function decodeHtml(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim()
}

function expandSearchQuery(raw: string): string {
  const norm = stripAccents(raw).toLowerCase().trim()
  if (!norm) return 'informatique'
  if (norm.includes('cyber')) return 'cybersecurite'
  if (norm.includes('full-stack') || norm.includes('fullstack') || norm.includes('full stack')) return 'developpeur full stack'
  if (norm.includes('cloud') || norm.includes('devops')) return 'devops cloud'
  if (norm.includes('data') || norm.includes('python')) return 'data python'
  return stripAccents(raw)
    .replace(/\b(eleve|etudiant|senior|junior|en|de|du|la|le|et)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 3)
    .join(' ') || 'informatique'
}

async function fetchFreshGoogleRss(
  query: string,
  geo: 'MA' | 'FR' | 'US',
  maxItems = 12
): Promise<Array<{ title: string; company: string; link: string; pubDate: string; pubMs: number; source: string }>> {
  try {
    const hl = geo === 'US' ? 'en' : 'fr'
    const ceid = `${geo}:${hl}`
    // Enforce recent results with Google News `when:30d`
    const datedQuery = `${query} when:30d`
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(datedQuery)}&hl=${hl}&gl=${geo}&ceid=${ceid}`
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      },
      signal: AbortSignal.timeout(6000),
    })
    if (!res.ok) return []
    const xml = await res.text()
    const items = xml.split('<item>').slice(1, maxItems + 1)

    const now = Date.now()
    const out: Array<{ title: string; company: string; link: string; pubDate: string; pubMs: number; source: string }> = []

    for (const it of items) {
      let title = decodeHtml(it.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '')
      const link = decodeHtml(it.match(/<link>([\s\S]*?)<\/link>/)?.[1] || '')
      const pubDate = decodeHtml(it.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || '')
      const source = decodeHtml(it.match(/<source[^>]*>([\s\S]*?)<\/source>/)?.[1] || 'Emploi Live')

      if (!title || !link) continue
      if (OUTDATED_YEAR_REGEX.test(title)) continue
      if (!RECRUITMENT_SIGNAL.test(`${title} ${source}`)) continue

      const pubMs = pubDate ? new Date(pubDate).getTime() : now
      if (Number.isFinite(pubMs) && now - pubMs > MAX_AGE_MS) continue

      let company = source
      if (title.includes(' - ')) {
        const parts = title.split(' - ')
        const tail = parts.pop()?.trim()
        title = parts.join(' - ').trim()
        if (tail) company = tail
      }

      const recruteMatch = title.match(/^([A-ZÀ-Ÿ][A-Za-zÀ-ÿ0-9&.\s]{2,36}?)\s+recrute\b/i)
      const recrutementMatch = title.match(/Recrutement\s+(?:de\s+|chez\s+)?([A-ZÀ-Ÿ][A-Za-zÀ-ÿ0-9&.\s]{2,34}?)(?:\s+(?:pour|au|à|en|de|:|-))/i)
      if (recruteMatch?.[1]) company = recruteMatch[1].trim()
      else if (recrutementMatch?.[1]) company = recrutementMatch[1].trim()

      out.push({ title, company, link, pubDate, pubMs: Number.isFinite(pubMs) ? pubMs : now, source })
    }
    return out
  } catch {
    return []
  }
}

export class DuckDuckGoJobsProvider implements JobSearchProvider {
  public readonly name = 'Web Search Live (Maroc & International)'

  public isAvailable(): boolean {
    return true
  }

  public async search(params: JobSearchParams): Promise<JobSearchProviderResult> {
    const startTime = Date.now()
    const rawKeyword = (params.search || params.profileContext?.headline || '').trim()
    const mainTerm = expandSearchQuery(rawKeyword)

    const explicitLocation = (params.location || '').trim()
    const rawLoc = explicitLocation || (params.profileContext?.city || params.profileContext?.country || 'Maroc').trim()
    const locNorm = stripAccents(rawLoc).toLowerCase()

    const isMoroccoTarget =
      /maroc|morocco|casa|rabat|fes|meknes|tanger|tangier|marrakech|agadir|oujda|kenitra|tetouan|sale|temara|mohammedia/.test(
        locNorm
      )
    const isFranceTarget = /france|paris|lyon|marseille|toulouse|nantes|lille|bordeaux/.test(locNorm)
    const geo: 'MA' | 'FR' | 'US' = isMoroccoTarget ? 'MA' : isFranceTarget ? 'FR' : 'MA'

    const queries: Array<{ q: string; geo: 'MA' | 'FR' | 'US' }> = []
    if (explicitLocation) {
      // Strictly respect user's explicitly requested city/country first
      queries.push({ q: `recrutement emploi ${stripAccents(explicitLocation)} ${mainTerm}`, geo })
      if (isMoroccoTarget) {
        queries.push({ q: `offre emploi ${stripAccents(explicitLocation)} maroc ${mainTerm}`, geo: 'MA' })
      } else {
        queries.push({ q: `hiring job ${stripAccents(explicitLocation)} ${mainTerm}`, geo: isFranceTarget ? 'FR' : 'US' })
      }
    } else if (isMoroccoTarget) {
      const specificCity = locNorm.includes('maroc') || locNorm.includes('morocco') ? '' : stripAccents(rawLoc)
      if (specificCity) {
        queries.push({ q: `recrutement ${specificCity} maroc ${mainTerm}`, geo: 'MA' })
      }
      queries.push({ q: `recrutement maroc ${mainTerm}`, geo: 'MA' })
      queries.push({ q: `offre emploi maroc ${mainTerm}`, geo: 'MA' })
    } else {
      queries.push({ q: `recrutement ${stripAccents(rawLoc)} ${mainTerm}`, geo })
      queries.push({ q: `recrutement maroc ${mainTerm}`, geo: 'MA' })
    }

    const batches = await Promise.all(queries.slice(0, 3).map((item) => fetchFreshGoogleRss(item.q, item.geo, 10)))
    const seen = new Set<string>()
    const offers: UnifiedJobOffer[] = []

    for (const batch of batches) {
      for (const item of batch) {
        const key = stripAccents(item.title).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60)
        if (seen.has(key)) continue
        seen.add(key)

        const lower = stripAccents(`${item.title} ${item.source}`).toLowerCase()
        let contract: JobContractType = 'CDI'
        if (lower.includes('stage') || lower.includes('pfe')) contract = 'Stage'
        else if (lower.includes('alternance')) contract = 'Alternance'
        else if (lower.includes('cdd')) contract = 'CDD'
        else if (lower.includes('freelance')) contract = 'Freelance'

        let workMode: JobWorkMode = 'onsite'
        if (lower.includes('remote') || lower.includes('teletravail')) {
          workMode = lower.includes('hybride') ? 'hybrid' : 'remote'
        } else if (lower.includes('hybride')) {
          workMode = 'hybrid'
        }

        let detectedCity = explicitLocation || 'Maroc'
        let isMoc = isMoroccoTarget || /maroc|dreamjob|rekrute|alwadifa|emploi\.ma/.test(lower)
        for (const [needle, label] of MOROCCO_CITIES) {
          if (lower.includes(needle)) {
            detectedCity = label
            isMoc = true
            break
          }
        }
        if (!isMoc) detectedCity = rawLoc

        offers.push({
          id: `live-ma-${Date.now()}-${offers.length}-${Math.random().toString(36).slice(2, 6)}`,
          title: item.title,
          company: item.company,
          location: detectedCity,
          country: isMoc ? 'Maroc' : rawLoc,
          contractType: contract,
          workMode,
          description: `Opportunité récente (${item.source}) : ${item.title}. Consultez l'annonce officielle ou préparez votre dossier directement via SmartMatch Nexus.`,
          summary: `${item.company} — ${item.title}`,
          skills: mainTerm.split(' ').filter((w) => w.length >= 3),
          url: item.link,
          source: isMoc ? `Maroc Live (${item.source})` : `Web Live (${item.source})`,
          sourceType: 'web_search',
          sourceLabel: isMoc ? `Maroc Direct · ${item.source}` : item.source,
          publishedAt: new Date(item.pubMs).toISOString(),
          isRemote: workMode === 'remote',
        })
      }
    }

    // Sort strictly newest first
    offers.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())

    return {
      providerName: this.name,
      jobs: offers,
      totalAvailable: offers.length,
      latencyMs: Date.now() - startTime,
    }
  }
}
