import { rename } from "node:fs/promises"

/**
 * Zapisuje plik obok i podmienia go jednym ruchem, żeby zapytanie w trakcie
 * zapisu nie trafiło na uciętego JSON-a.
 */
export async function writeJson(path: string, data: unknown, indent?: number) {
  const tmp = `${path}.tmp`
  await Bun.write(tmp, JSON.stringify(data, null, indent))
  await rename(tmp, path)
}

export const getAbsoluteFilePath = (path: string) =>
  `${Bun.main.slice(
    0,
    Bun.main.indexOf("elysia-timetable-scraper") +
      "elysia-timetable-scraper".length
  )}${path}`
