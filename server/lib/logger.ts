const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 } as const
type Level = keyof typeof LEVELS

function resolveThreshold(): number {
  const requested = process.env.LOG_LEVEL as Level | undefined
  if (requested && requested in LEVELS) return LEVELS[requested]
  return process.env.NODE_ENV === 'test' ? LEVELS.silent : LEVELS.info
}

const threshold = resolveThreshold()

function write(level: Exclude<Level, 'silent'>, message: string, meta?: unknown): void {
  if (LEVELS[level] < threshold) return
  const line = `${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} ${message}`
  const emit = level === 'error' || level === 'warn' ? console.error : console.log
  if (meta === undefined) emit(line)
  else emit(line, meta)
}

export const logger = {
  debug: (message: string, meta?: unknown) => write('debug', message, meta),
  info: (message: string, meta?: unknown) => write('info', message, meta),
  warn: (message: string, meta?: unknown) => write('warn', message, meta),
  error: (message: string, meta?: unknown) => write('error', message, meta),
}
