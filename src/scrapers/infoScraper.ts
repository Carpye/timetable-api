import { load } from "cheerio"
import config from "../config"
import { api } from "../lib/api"
import chalk from "chalk"
import { writeJson } from "../lib/utils"
import { scraperLog } from "../lib/console"

export async function scrapeInfos() {
  console.log(scraperLog, chalk.greenBright("Scraping infos..."))

  const ids = await Bun.file("./src/parsed/ids.json").json()

  const infos: { id: string; name: string }[] = []

  for (const id of ids) {
    const { data: html } = await api.get(`${config.timetablesUrl}/${id}.html`)

    if (!html) {
      console.warn(
        scraperLog,
        chalk.yellow(`No response for ${id}, keeping the previous data`)
      )
      return
    }

    const $ = load(html)
    const name = $("span.tytulnapis").text()
    infos.push({
      id,
      name,
    })
  }

  await writeJson("./src/parsed/infos.json", infos, 2)

  console.log(
    scraperLog,
    chalk.greenBright("Scraped infos: ", chalk.yellowBright(infos.length))
  )

  return true
}
