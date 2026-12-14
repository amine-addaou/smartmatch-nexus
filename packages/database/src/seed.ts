// ==============================================================================
// SmartMatch Nexus — Script de génération de données de test (Seed)
// Données complètes, réalistes et prêtes pour la démonstration
// ==============================================================================

import 'dotenv/config'
import { getDatabase } from './client'
import {
  users,
  companies,
  recruiterProfiles,
  candidateProfiles,
  candidateSkills,
  candidateExperiences,
  candidateEducations,
  jobs,
  consentRecords,
} from './schema/index'
import { eq } from 'drizzle-orm'

async function seed(): Promise<void> {
  console.log('🌱 Démarrage de l\'initialisation des données de test...')
  const db = getDatabase()

  // 1. Administrateur de la plateforme
  const [admin] = await db
    .insert(users)
    .values({
      email: 'admin@smartmatch-nexus.com',
      emailVerified: true,
      // Mot de passe par défaut : AdminPassword123!
      passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$eGFtcGxlc2FsdDEyMzQ1Njc4$Wf85rO1pXN3Xk67s4E+gT5KzV9hTf4X9yE0x7a8b9c0',
      role: 'platform_admin',
      status: 'active',
      firstName: 'Admin',
      lastName: 'Nexus',
    })
    .onConflictDoNothing()
    .returning()

  // 2. Entreprise partenaire
  const [company] = await db
    .insert(companies)
    .values({
      name: 'TechNova Solutions',
      slug: 'technova-solutions',
      description: 'Leader en ingénierie logicielle et intelligence artificielle au Maroc et à l\'international.',
      website: 'https://technova.example.com',
      size: 'medium',
      sector: 'Technologies & IA',
      city: 'Casablanca',
      country: 'Maroc',
      status: 'active',
    })
    .onConflictDoNothing()
    .returning()

  // 3. Utilisateur Recruteur
  const [recruiterUser] = await db
    .insert(users)
    .values({
      email: 'recruteur@technova.example.com',
      emailVerified: true,
      passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$eGFtcGxlc2FsdDEyMzQ1Njc4$Wf85rO1pXN3Xk67s4E+gT5KzV9hTf4X9yE0x7a8b9c0',
      role: 'recruiter',
      status: 'active',
      firstName: 'Karim',
      lastName: 'Bennani',
      subscriptionPlan: 'free',
      subscriptionStatus: 'inactive',
    })
    .onConflictDoNothing()
    .returning()

  if (recruiterUser && company) {
    await db
      .insert(recruiterProfiles)
      .values({
        userId: recruiterUser.id,
        companyId: company.id,
        jobTitle: 'Responsable Recrutement Technique',
        bio: 'Passionné par la découverte de talents et les architectures logicielles innovantes.',
      })
      .onConflictDoNothing()
  }

  // 4. Utilisateur Candidat
  const [candidateUser] = await db
    .insert(users)
    .values({
      email: 'candidat@example.com',
      emailVerified: true,
      passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$eGFtcGxlc2FsdDEyMzQ1Njc4$Wf85rO1pXN3Xk67s4E+gT5KzV9hTf4X9yE0x7a8b9c0',
      role: 'candidate',
      status: 'active',
      firstName: 'Sarah',
      lastName: 'El Mansouri',
    })
    .onConflictDoNothing()
    .returning()

  if (candidateUser) {
    const [candProfile] = await db
      .insert(candidateProfiles)
      .values({
        userId: candidateUser.id,
        headline: 'Ingénieure Fullstack Senior TypeScript & IA',
        summary: '5 ans d\'expérience dans la conception d\'architectures web distribuées, Fastify, Next.js, et pipelines LLM.',
        ghostModeEnabled: true,
        availability: 'immediately',
        experienceLevel: 'senior',
        totalYearsExperience: 5,
        desiredContracts: ['cdi', 'freelance'],
        desiredWorkModes: ['hybrid', 'remote'],
        desiredSalaryMin: 22000,
        desiredSalaryMax: 35000,
        currentCity: 'Casablanca',
        currentCountry: 'Maroc',
        profileCompleteness: 95,
      })
      .onConflictDoNothing()
      .returning()

    if (candProfile) {
      // Compétences
      await db.insert(candidateSkills).values([
        { candidateProfileId: candProfile.id, name: 'TypeScript', level: 'expert', yearsOfExperience: 5 },
        { candidateProfileId: candProfile.id, name: 'Node.js', level: 'expert', yearsOfExperience: 5 },
        { candidateProfileId: candProfile.id, name: 'Fastify', level: 'advanced', yearsOfExperience: 3 },
        { candidateProfileId: candProfile.id, name: 'React / Next.js', level: 'advanced', yearsOfExperience: 4 },
        { candidateProfileId: candProfile.id, name: 'PostgreSQL & pgvector', level: 'advanced', yearsOfExperience: 3 },
        { candidateProfileId: candProfile.id, name: 'Docker', level: 'intermediate', yearsOfExperience: 3 },
      ])

      // Expériences
      await db.insert(candidateExperiences).values([
        {
          candidateProfileId: candProfile.id,
          title: 'Lead Développeuse Fullstack',
          company: 'Fintech Innovations',
          startDate: new Date('2022-01-01'),
          isCurrentPosition: true,
          description: 'Direction technique de l\'équipe de 6 développeurs sur l\'API Fastify et le frontend Next.js.',
          achievements: ['Réduction de 40% de la latence API', 'Migration vers PostgreSQL pgvector'],
          skills: ['TypeScript', 'Fastify', 'pgvector'],
        },
      ])

      // Consentements
      await db.insert(consentRecords).values([
        { userId: candidateUser.id, consentType: 'profile_visible_to_recruiters', granted: true },
        { userId: candidateUser.id, consentType: 'ai_processing_cv', granted: true },
        { userId: candidateUser.id, consentType: 'email_notifications', granted: true },
      ])
    }
  }

  // 5. Offres d'emploi de test
  if (company && recruiterUser) {
    await db.insert(jobs).values([
      {
        title: 'Ingénieur Full Stack TypeScript / Fastify Senior',
        description: 'Nous recrutons un(e) développeur(se) senior passionné(e) par TypeScript, Node.js et les modèles d\'IA pour concevoir notre nouvelle génération de plateformes cloud.',
        contractType: 'cdi',
        workMode: 'hybrid',
        experienceLevel: 'senior',
        salaryMin: 20000,
        salaryMax: 30000,
        city: 'Casablanca',
        country: 'Maroc',
        isRemote: false,
        companyId: company.id,
        companyName: company.name,
        createdByUserId: recruiterUser.id,
        requiredSkills: [
          { name: 'TypeScript', isMandatory: true },
          { name: 'Node.js', isMandatory: true },
          { name: 'Fastify', isMandatory: false },
          { name: 'PostgreSQL', isMandatory: true },
        ],
        status: 'published',
        publishedAt: new Date(),
      },
      {
        title: 'DevOps & Cloud Engineer (Kubernetes / Docker)',
        description: 'Rejoignez notre équipe infrastructure pour automatiser nos déploiements CI/CD, gérer nos clusters K8s et optimiser les coûts cloud.',
        contractType: 'cdi',
        workMode: 'remote',
        experienceLevel: 'mid',
        salaryMin: 18000,
        salaryMax: 26000,
        city: 'Rabat',
        country: 'Maroc',
        isRemote: true,
        companyId: company.id,
        companyName: company.name,
        createdByUserId: recruiterUser.id,
        requiredSkills: [
          { name: 'Docker', isMandatory: true },
          { name: 'Kubernetes', isMandatory: true },
          { name: 'CI/CD', isMandatory: true },
        ],
        status: 'published',
        publishedAt: new Date(),
      },
    ])
  }

  console.log('✅ Seeding terminé avec succès !')
  process.exit(0)
}

seed().catch((err) => {
  console.error('❌ Erreur lors du seeding :', err)
  process.exit(1)
})
