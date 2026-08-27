import { scrapTimetable } from "../scrapers/timetablesScraper"

const args = process.argv.slice(2);

let id: string | undefined;

if (args[0] === "--id" || args[0] === "-i") {
  id = args[1];
} else if (args[0] && !args[0].startsWith("-")) {
  id = args[0];
}

if (!id) {
  console.error("Error: ID is required.");
  console.error("Usage: bun test.ts <id>");
  console.error("   or: bun test.ts --id <id>");
  console.error("   or: bun test.ts -i <id>");
  process.exit(1);
}

console.log("Scraping id: ", id)
scrapTimetable(id)
