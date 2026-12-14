import { Cheerio, load } from "cheerio"
import config from "../config"
import { api } from "../lib/api"
import { getInfos } from "../routes/info/handlers"
import { getName } from "../routes/names/handlers"
import { Lesson, Timetable } from "../types"
import chalk from "chalk"
import { scraperLog } from "../lib/console"
import { writeJson } from "../lib/utils"

/*
  ! DISCLAIMER !

  This code is awful and I'm sorry for that. I'm not proud of it but it works.
  Working with scraping vulcan-generated timetable is a nightmare.

*/

export async function scrapeTimetables() {
  const infos = await getInfos()

  const timetables: Timetable[] = []

  const start = Date.now()

  console.log(scraperLog, chalk.greenBright("Scraping timetables..."))

  for (const info of infos) {
    const timetable = await scrapTimetable(info.id)
    if (!timetable) {
      console.warn(
        scraperLog,
        chalk.yellow(`No response for ${info.id}, keeping the previous data`)
      )
      return
    }
    timetables.push(timetable)
  }

  const end = Date.now()

  console.log(
    scraperLog,
    chalk.greenBright("Scrapped"),
    chalk.yellowBright(timetables.length),
    chalk.greenBright("timetables in"),
    chalk.yellowBright(`${(end / 1000 - start / 1000).toFixed(2)}s`),
    chalk.blueBright(`[${new Date().toLocaleTimeString()}]`)
  )

  await writeJson("./src/parsed/timetables.json", timetables)

  return true
}

export async function scrapTimetable(id = "o12") {
  if (id.match(/^[son]\d{1,3}/) === null) {
    throw new Error("Invalid id: " + id)
  }
  const { data: html } = await api.get(`${config.timetablesUrl}/${id}.html`)

  if (!html) {
    console.warn(
      scraperLog,
      chalk.yellow("Received empty response, skipping scraping")
    )
    return
  }

  const $ = load(html)

  const name = await getName(id)

  const timetable: Timetable = {
    id: "",
    name: "",
    type: "",
    hours: [],
    lessons: {
      poniedzialek: [],
      wtorek: [],
      sroda: [],
      czwartek: [],
      piatek: [],
    },
  }

  timetable.id = id
  timetable.type = id.startsWith("o")
    ? "class"
    : id.startsWith("n")
    ? "teacher"
    : "classroom"
  timetable.name = name

  $("table.tabela td.g").each((_, el) => {
    const hour = $(el /*el is the same as (this) but (this) is not type-safe */)
      .text()
      .trim()

    timetable.hours.push(hour)
  })

  const filter = id.startsWith("o")
    ? "class"
    : id.startsWith("n")
    ? "teacher"
    : "classroom"

  $("table.tabela td.l").each((i, el) => {
    const isEmpty = $(el).text() === "\u00a0"

    const childs: any = []

    $(el)
      .children()
      .each((_, el) => {
        childs.push($(el).get(0)?.tagName)
      })

    const isDouble =
      childs[0] === "span" && childs[1] === "br" && childs[2] === "span"

    let classId = ""
    let className = ""
    let classShortname = ""

    let teacherId = ""
    let teacherName = ""
    let teacherShortname = ""

    let classroomId = ""
    let classroomName = ""
    let classroomShortname = ""

    switch (filter) {
      case "class":
        classId = id
        className = name
        classShortname = name
        break
      case "teacher":
        teacherId = id
        teacherName = name
        teacherShortname = name
        break
      case "classroom":
        classroomId = id
        classroomName = name
        classroomShortname = name
        break
    }

    let subject = isEmpty ? "" : $(el).find(" .p").text()

    const group = $(el).text().includes("1/2")
      ? "1/2"
      : $(el).text().includes("2/2")
      ? "2/2"
      : null

    if (group && !subject) subject = $(el).find("span > .p").text()

    const teacher = $(el).find(".n")
    if (teacher.length) {
      teacherId = teacher.attr("href")!.replace(".html", "")
      teacherShortname = teacher.text()
    }

    const classroom = $(el).find(".s")

    if (classroom.length) {
      if (classroom.text() === "@") {
        classroomId = "#"
      } else {
        classroomId = classroom.attr("href")!.replace(".html", "")
      }
      
      classroomShortname = classroom.text()
    }

    const classInfo = $(el).find(".o")
    if (classInfo.length) {
      classId = classInfo.attr("href")!.replace(".html", "")
      classShortname = classInfo.text()
    }

    let lesson: Lesson = {
      isDouble,
      isEmpty,
      classes: [
        {
          class: {
            id: classId,
            group: group,
            shortname: classShortname,
          },
          classroom: {
            id: classroomId,
            shortname: classroomShortname,
          },
          teacher: {
            id: teacherId,
            shortname: teacherShortname,
          },
          subject: {
            name: subject,
          },
        },
      ],
    }

    if (isDouble) {
      const [firstClass, secondClass] = $(el).find("> span");
    
      const parseClass = (
        classEl: Cheerio<any>,
        group: "1/2" | "2/2",
      ) => {
        const pElements = classEl.find("span.p");
    
        /*
         * SUBJECT + CLASS
         *
         * Standard:
         * <span class="p">PrDoT apkWEB-1/2</span>
         *
         * Special:
         * <span class="p">p. sam - war</span>-2/2
         * <span class="p">#1ab</span>
         */
    
        const firstP = pElements.first();
        const firstPText = firstP.text().trim();
    
        let subject = firstPText;
        let className = firstPText;
    
        // Sprawdzamy, czy mamy specjalny przypadek:
        // grupa znajduje się poza span.p
        const fullText = classEl.text().trim();
        const groupSuffix = `-${group}`;
    
        if (
          firstP.length &&
          !firstPText.endsWith(groupSuffix) &&
          fullText.includes(groupSuffix)
        ) {
          // np. "p. sam - war"
          subject = firstPText;
    
          // np. "p. sam - war-2/2"
          className = `${firstPText}${groupSuffix}`;
        } else if (firstPText.endsWith(groupSuffix)) {
          // Standardowy przypadek:
          // "PrDoT apkWEB-1/2"
    
          subject = firstPText.slice(0, -groupSuffix.length).trim();
          className = firstPText;
        }
    
        /*
         * TEACHER
         */
    
        const teacherEl = classEl.find("a.n").first();
    
        let teacher = "#";
        let teacherId = "#";
    
        if (teacherEl.length) {
          teacher = teacherEl.text().trim();
    
          const href = teacherEl.attr("href");
    
          if (href) {
            teacherId = href.replace(".html", "");
          }
        } else {
          /*
           * Special case:
           *
           * <span class="p">p. sam - war</span>-2/2
           * <span class="p">#1ab</span>
           * <a class="s">D26</a>
           *
           * Drugie span.p jest nauczycielem.
           */
          const secondP = pElements.eq(1);
    
          if (secondP.length) {
            teacher = secondP.text().trim();
          }
        }
    
        /*
         * CLASSROOM
         */
    
        const classroomEl = classEl.find("a.s").first();
    
        let classroom = "#";
        let classroomId = "#";
    
        if (classroomEl.length) {
          classroom = classroomEl.text().trim();
    
          const href = classroomEl.attr("href");
    
          if (href) {
            classroomId = href.replace(".html", "");
          }
        }
    
        return {
          class: {
            id: "#",
            group,
            shortname: className,
          },
          classroom: {
            id: classroomId,
            shortname: classroom,
          },
          teacher: {
            id: teacherId,
            shortname: teacher,
          },
          subject: {
            name: subject,
          },
        };
      };
    
      lesson.classes = [
        parseClass($(firstClass), "1/2"),
        parseClass($(secondClass), "2/2"),
      ];
    }

    switch (i % 5) {
      case 0:
        timetable.lessons.poniedzialek.push(lesson)
        break
      case 1:
        timetable.lessons.wtorek.push(lesson)
        break
      case 2:
        timetable.lessons.sroda.push(lesson)
        break
      case 3:
        timetable.lessons.czwartek.push(lesson)
        break
      case 4:
        timetable.lessons.piatek.push(lesson)
        break
    }
  })

  return timetable
}
