// ==============================================================================
// SmartMatch Nexus — Logger structuré avec Pino
// ==============================================================================

import pino, { type LoggerOptions } from 'pino'

const isDev = process.env['NODE_ENV'] === 'development'

const loggerOptions: LoggerOptions = {
  level: process.env['LOG_LEVEL'] ?? 'info',
  formatters: {
    level: (label) => ({ level: label }),
  },
  redact: {
    // Ne jamais logger ces champs sensibles
    paths: [
      'password',
      'passwordHash',
      'token',
      'sessionToken',
      'apiKey',
      'secret',
      'authorization',
      'cookie',
      '*.password',
      '*.passwordHash',
      '*.token',
      '*.apiKey',
    ],
    censor: '[REDACTED]',
  },
  base: {
    service: 'smartmatch-api',
    version: process.env['npm_package_version'] ?? '1.0.0',
    env: process.env['NODE_ENV'] ?? 'development',
  },
}

if (isDev) {
  loggerOptions.transport = {
    target: 'pino-pretty',
    options: {
      colorize: true,
      translateTime: 'HH:MM:ss',
      ignore: 'pid,hostname',
    },
  }
}

export const logger = pino(loggerOptions)

// Logger enfant pour les modules spécifiques
export function createModuleLogger(module: string) {
  return logger.child({ module })
}
