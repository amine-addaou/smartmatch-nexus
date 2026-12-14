// ==============================================================================
// SmartMatch Nexus — Schémas de validation Zod partagés
// ==============================================================================

import { z } from 'zod'

// ==============================================================================
// Validation de base
// ==============================================================================

export const emailSchema = z
  .string()
  .email('Adresse email invalide')
  .max(254, 'Email trop long')
  .toLowerCase()
  .trim()

export const passwordSchema = z
  .string()
  .min(12, 'Le mot de passe doit contenir au moins 12 caractères')
  .max(128, 'Le mot de passe est trop long')
  .regex(/[a-z]/, 'Le mot de passe doit contenir au moins une lettre minuscule')
  .regex(/[A-Z]/, 'Le mot de passe doit contenir au moins une lettre majuscule')
  .regex(/\d/, 'Le mot de passe doit contenir au moins un chiffre')
  .regex(/[^A-Za-z0-9]/, 'Le mot de passe doit contenir au moins un caractère spécial (!@#$%^&*...)')

export interface PasswordStrengthResult {
  score: number
  label: 'weak' | 'fair' | 'good' | 'strong'
  hasMinLength: boolean
  hasUpper: boolean
  hasLower: boolean
  hasNumber: boolean
  hasSpecial: boolean
  isValid: boolean
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const hasMinLength = password.length >= 12
  const hasUpper = /[A-Z]/.test(password)
  const hasLower = /[a-z]/.test(password)
  const hasNumber = /\d/.test(password)
  const hasSpecial = /[^A-Za-z0-9]/.test(password)

  let score = 0
  if (hasMinLength) score++
  if (hasUpper && hasLower) score++
  if (hasNumber) score++
  if (hasSpecial) score++

  let label: 'weak' | 'fair' | 'good' | 'strong' = 'weak'
  if (score >= 4 && password.length >= 14) label = 'strong'
  else if (score >= 4) label = 'good'
  else if (score >= 2) label = 'fair'

  const isValid = hasMinLength && hasUpper && hasLower && hasNumber && hasSpecial

  return {
    score,
    label,
    hasMinLength,
    hasUpper,
    hasLower,
    hasNumber,
    hasSpecial,
    isValid,
  }
}

export const uuidSchema = z.string().uuid('Identifiant invalide')

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

// ==============================================================================
// Authentification
// ==============================================================================

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  firstName: z.string().min(1, 'Le prénom est requis').max(100).trim(),
  lastName: z.string().min(1, 'Le nom est requis').max(100).trim(),
  role: z.enum(['candidate', 'recruiter']).default('candidate'),
  companyName: z.string().max(200).trim().optional(),
  acceptTerms: z.literal(true, {
    errorMap: () => ({ message: 'Vous devez accepter les conditions d\'utilisation' }),
  }),
  ghostModeEnabled: z.boolean().default(false),
})

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Mot de passe requis'),
})

export const forgotPasswordSchema = z.object({
  email: emailSchema,
})

export const resendVerificationSchema = z.object({
  email: emailSchema,
})

export const verifyOtpSchema = z.object({
  email: emailSchema,
  otp: z.string().length(6, 'Le code doit contenir exactement 6 chiffres').regex(/^\d{6}$/, 'Le code doit être composé de 6 chiffres'),
})

export const resetPasswordSchema = z
  .object({
    token: z.string().min(1).optional(),
    otp: z.string().length(6).regex(/^\d{6}$/).optional(),
    email: emailSchema.optional(),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.token || (data.otp && data.email), {
    message: 'Le lien ou le code à 6 chiffres avec email est requis',
    path: ['token'],
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Les mots de passe ne correspondent pas',
    path: ['confirmPassword'],
  })

// ==============================================================================
// Profil candidat
// ==============================================================================

export const updateCandidateProfileSchema = z.object({
  firstName: z.string().min(1).max(100).trim().optional(),
  lastName: z.string().min(1).max(100).trim().optional(),
  email: emailSchema.optional(),
  avatarUrl: z.string().optional().or(z.literal('')),
  headline: z.string().max(200).trim().optional(),
  summary: z.string().max(5000).trim().optional(),
  ghostModeEnabled: z.boolean().optional(),
  availability: z
    .enum(['immediately', 'one_month', 'three_months', 'not_available'])
    .optional(),
  experienceLevel: z
    .enum(['junior', 'mid', 'senior', 'expert', 'executive'])
    .optional(),
  desiredContracts: z
    .array(
      z.enum(['cdi', 'cdd', 'freelance', 'stage', 'alternance', 'interim', 'consultant', 'other'])
    )
    .optional(),
  desiredWorkModes: z.array(z.enum(['on_site', 'remote', 'hybrid'])).optional(),
  desiredSalaryMin: z.number().int().min(0).max(1000000).optional(),
  desiredSalaryMax: z.number().int().min(0).max(1000000).optional(),
  willingToRelocate: z.boolean().optional(),
  remoteOnly: z.boolean().optional(),
  phoneNumber: z
    .string()
    .regex(/^\+?[\d\s\-().]{7,30}$/, 'Numéro de téléphone invalide')
    .optional()
    .or(z.literal('')),
  linkedinUrl: z.string().url().max(500).optional().or(z.literal('')),
  githubUrl: z.string().url().max(500).optional().or(z.literal('')),
  portfolioUrl: z.string().url().max(500).optional().or(z.literal('')),
  currentCity: z.string().max(100).trim().optional(),
  currentCountry: z.string().max(100).trim().optional(),
})

// ==============================================================================
// Offres d'emploi
// ==============================================================================

export const createJobSchema = z.object({
  title: z.string().min(3, 'Titre requis (minimum 3 caractères)').max(300).trim(),
  description: z
    .string()
    .min(50, 'Description trop courte (minimum 50 caractères)')
    .max(50000)
    .trim(),
  requirements: z.string().max(20000).optional(),
  niceToHave: z.string().max(20000).optional(),
  contractType: z
    .enum(['cdi', 'cdd', 'freelance', 'stage', 'alternance', 'interim', 'consultant', 'other'])
    .optional(),
  workMode: z.enum(['on_site', 'remote', 'hybrid']).optional(),
  experienceLevel: z
    .enum(['junior', 'mid', 'senior', 'expert', 'executive'])
    .optional(),
  salaryMin: z.number().int().min(0).optional(),
  salaryMax: z.number().int().min(0).optional(),
  city: z.string().max(100).trim().optional(),
  country: z.string().max(100).trim().optional(),
  isRemote: z.boolean().default(false),
  closingDate: z.string().datetime().optional(),
  requiredSkills: z
    .array(
      z.object({
        name: z.string().min(1).max(200).trim(),
        level: z.enum(['beginner', 'intermediate', 'advanced', 'expert']).optional(),
        yearsRequired: z.number().int().min(0).max(50).optional(),
        isMandatory: z.boolean().default(true),
      })
    )
    .max(30)
    .default([]),
  niceToHaveSkills: z
    .array(
      z.object({
        name: z.string().min(1).max(200).trim(),
        level: z.enum(['beginner', 'intermediate', 'advanced', 'expert']).optional(),
        yearsRequired: z.number().int().min(0).max(50).optional(),
        isMandatory: z.boolean().default(false),
      })
    )
    .max(20)
    .default([]),
})

// ==============================================================================
// Consentements
// ==============================================================================

export const upsertConsentSchema = z.object({
  consentType: z.enum([
    'profile_visible_to_recruiters',
    'ai_processing_cv',
    'ai_processing_external',
    'email_notifications',
    'telegram_notifications',
    'job_alerts',
    'partner_sharing',
    'analytics',
    'marketing',
  ]),
  granted: z.boolean(),
})

// ==============================================================================
// Entreprise
// ==============================================================================

export const createCompanySchema = z.object({
  name: z.string().min(2).max(200).trim(),
  description: z.string().max(5000).trim().optional(),
  website: z.string().url().max(500).optional().or(z.literal('')),
  size: z.enum(['startup', 'small', 'medium', 'large', 'enterprise']).optional(),
  sector: z.string().max(200).trim().optional(),
  city: z.string().max(100).trim().optional(),
  country: z.string().max(100).trim().optional(),
  linkedinUrl: z.string().url().max(500).optional().or(z.literal('')),
})

// ==============================================================================
// Types dérivés des schémas
// ==============================================================================

export type RegisterInput = z.infer<typeof registerSchema>
export type LoginInput = z.infer<typeof loginSchema>
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>
export type UpdateCandidateProfileInput = z.infer<typeof updateCandidateProfileSchema>
export type CreateJobInput = z.infer<typeof createJobSchema>
export type UpsertConsentInput = z.infer<typeof upsertConsentSchema>
export type CreateCompanyInput = z.infer<typeof createCompanySchema>
export type PaginationInput = z.infer<typeof paginationSchema>
