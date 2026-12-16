// ╔══════════════════════════════════════════════════════════╗
//   Программа 9 из 16 · Kotlin · «Какая ракета выше?»
//   Столбики ракет растут на экране в одном масштабе,
//   рядом для сравнения — статуя Свободы.
//   Запуск:  kotlinc 09_kotlin_heights.kt -include-runtime -d heights.jar
//            java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -jar heights.jar
// ╚══════════════════════════════════════════════════════════╝

const val SAND = "\u001b[38;2;200;165;136m"
const val SPICE = "\u001b[38;2;140;94;71m"
const val CREAM = "\u001b[38;2;244;234;223m"
const val MILL = "\u001b[38;2;89;60;51m"
const val RESET = "\u001b[0m"

data class Rocket(val name: String, val height: Int, val mass: String, val year: String, val note: String)

val rockets = listOf(
    Rocket("Восток", 38, "287 т", "1961", "первый полёт человека"),
    Rocket("Союз-2", 46, "312 т", "2004", "возит экипажи на МКС"),
    Rocket("Falcon 9", 70, "549 т", "2010", "многоразовая 1-я ступень"),
    Rocket("Статуя Свободы", 93, "—", "1886", "для сравнения"),
    Rocket("Сатурн V", 111, "2 950 т", "1967", "долетела до Луны"),
    Rocket("Starship", 121, "≈ 5 000 т", "2023", "самая мощная в истории")
)

const val ROWS = 22          // высота графика в строках
const val COL = 13           // ширина колонки

fun cell(text: String) = text.padEnd(COL).take(COL)

fun main() {
    print("\u001b[2J\u001b[?25l")
    val maxH = rockets.map { it.height }.reduce { a, b -> maxOf(a, b) }
    for (frame in 0..maxH + 1 step 2) {
        val sb = StringBuilder("\u001b[H")
        sb.append("$SAND  КАКАЯ РАКЕТА ВЫШЕ?   ${SPICE}1 клетка ≈ ${maxH / ROWS + 1} м$RESET\u001b[K\n\n")
        for (row in ROWS downTo 1) {
            sb.append("$MILL${(row * maxH / ROWS).toString().padStart(4)} м ┤$RESET")
            for ((i, r) in rockets.withIndex()) {
                val shown = minOf(r.height, frame)
                val filled = shown * ROWS / maxH
                val color = if (r.name == "Статуя Свободы") MILL else if (i % 2 == 0) SAND else SPICE
                val body = when {
                    row == filled + 1 && shown > 0 -> "$CREAM${cell("   ${shown} м")}$RESET"
                    row == filled && shown == r.height -> "$color${cell(if (r.name == "Статуя Свободы") "    ▄█▄" else "    /██\\")}$RESET"
                    row <= filled -> "$color${cell("    ████")}$RESET"
                    else -> cell("")
                }
                sb.append(body)
            }
            sb.append("\u001b[K\n")
        }
        sb.append("$MILL       └" + "─".repeat(COL * rockets.size) + "$RESET\u001b[K\n")
        sb.append("        ")
        for (r in rockets) sb.append("$CREAM${cell(r.name.replace("Статуя Свободы", "Ст. Свободы"))}$RESET")
        sb.append("\u001b[K\n")
        print(sb)
        Thread.sleep(45)
    }
    print("\u001b[?25h\n")
    println("$SAND  ${"Ракета".padEnd(16)}${"Год".padEnd(7)}${"Высота".padEnd(9)}${"Масса".padEnd(12)}Чем знаменита$RESET")
    for (r in rockets) {
        println("$CREAM  ${r.name.padEnd(16)}${r.year.padEnd(7)}${(r.height.toString() + " м").padEnd(9)}${r.mass.padEnd(12)}$SPICE${r.note}$RESET")
        Thread.sleep(250)
    }
    println("\n$SAND  ★ Starship выше 40-этажного дома, а Сатурн V выше статуи Свободы.$RESET")
}
