import { describe, it, expect } from 'vitest'
import { calculateMatchDetails } from '../src/services/matching.js'

describe('Hybrid Matching Algorithm v1.2', () => {
  const mockJob: any = {
    id: 'job-123',
    title: 'Senior TypeScript Engineer',
    description: 'Looking for a senior TypeScript developer with Node.js and PostgreSQL experience.',
    contractType: 'cdi',
    workMode: 'hybrid',
    city: 'Casablanca',
    country: 'Maroc',
    salaryMin: 20000,
    salaryMax: 30000,
    isRemote: false,
    requiredSkills: [
      { name: 'TypeScript', isMandatory: true },
      { name: 'Node.js', isMandatory: true },
      { name: 'PostgreSQL', isMandatory: false },
    ],
    niceToHaveSkills: [
      { name: 'Docker', isMandatory: false },
    ],
  }

  it('should compute high match score when skills and criteria match perfectly', () => {
    const mockCandidate: any = {
      id: 'cand-1',
      desiredContracts: ['cdi'],
      desiredWorkModes: ['hybrid'],
      desiredSalaryMin: 22000,
      currentCity: 'Casablanca',
      currentCountry: 'Maroc',
      remoteOnly: false,
      willingToRelocate: false,
    }

    const candidateSkills = [
      { name: 'TypeScript', level: 'expert' },
      { name: 'Node.js', level: 'expert' },
      { name: 'PostgreSQL', level: 'advanced' },
      { name: 'Docker', level: 'intermediate' },
    ]

    // Distance cosinus 0.15 = forte similarité sémantique (85%)
    const result = calculateMatchDetails(mockJob, mockCandidate, candidateSkills, 0.15)

    expect(result.overallScore).toBeGreaterThanOrEqual(85)
    expect(result.mobilityCompatible).toBe(true)
    expect(result.matchingSkills).toContain('TypeScript')
    expect(result.matchingSkills).toContain('Node.js')
    expect(result.missingSkills.length).toBe(0)
    expect(result.satisfiedRequirements.length).toBeGreaterThan(0)
  })

  it('should identify missing mandatory skills and lower the score accordingly', () => {
    const mockCandidate: any = {
      id: 'cand-2',
      desiredContracts: ['cdi'],
      desiredWorkModes: ['hybrid'],
      currentCity: 'Casablanca',
      remoteOnly: false,
    }

    // Le candidat n'a pas TypeScript
    const candidateSkills = [
      { name: 'Python', level: 'expert' },
      { name: 'Django', level: 'expert' },
    ]

    const result = calculateMatchDetails(mockJob, mockCandidate, candidateSkills, 0.7)

    expect(result.overallScore).toBeLessThan(60)
    expect(result.missingSkills).toContain('TypeScript')
    expect(result.missingSkills).toContain('Node.js')
    expect(result.unsatisfiedRequirements.some((r) => r.includes('manquante'))).toBe(true)
  })

  it('should detect mobility incompatibility when candidate requires 100% remote on on-site/hybrid job', () => {
    const mockCandidate: any = {
      id: 'cand-3',
      desiredContracts: ['cdi'],
      desiredWorkModes: ['remote'],
      currentCity: 'Tanger',
      remoteOnly: true, // Veut uniquement du télétravail
      willingToRelocate: false,
    }

    const candidateSkills = [{ name: 'TypeScript' }, { name: 'Node.js' }]

    const result = calculateMatchDetails(mockJob, mockCandidate, candidateSkills, 0.2)

    expect(result.mobilityCompatible).toBe(false)
    expect(result.unsatisfiedRequirements.some((r) => r.includes('télétravail'))).toBe(true)
  })
})
