import { createInterface } from 'node:readline/promises'

export async function ask(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    return (await rl.question(question)).trim()
  } finally {
    rl.close()
  }
}

/** Reads a line without echoing it, so a typed password is not left on screen. */
export async function askHidden(question: string): Promise<string> {
  const { stdin, stdout } = process

  if (!stdin.isTTY) {
    // No terminal to hide input from (piped or redirected). Read normally.
    return ask(question)
  }

  return new Promise<string>((resolve, reject) => {
    stdout.write(question)
    stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding('utf8')

    let value = ''
    const finish = (result: string | Error) => {
      stdin.off('data', onData)
      stdin.setRawMode(false)
      stdin.pause()
      stdout.write('\n')
      if (result instanceof Error) reject(result)
      else resolve(result)
    }

    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') return finish(value)
        if (char === '\u0003') return finish(new Error('Cancelled')) // Ctrl+C
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1)
        else if (char >= ' ') value += char
      }
    }

    stdin.on('data', onData)
  })
}
