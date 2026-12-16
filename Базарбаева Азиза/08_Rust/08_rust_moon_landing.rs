// ╔══════════════════════════════════════════════════════════╗
//   Программа 8 из 16 · Rust · «Посадка на Луну»
//   Физическая модель: лунная гравитация 1,62 м/с², двигатель,
//   топливо. Автопилот сажает модуль «Орёл», как в 1969 году.
//   Запуск:  rustc -O 08_rust_moon_landing.rs -o moon && ./moon
// ╚══════════════════════════════════════════════════════════╝
use std::io::{self, Write};
use std::thread::sleep;
use std::time::Duration;

const SAND: &str = "\x1b[38;2;200;165;136m";
const SPICE: &str = "\x1b[38;2;140;94;71m";
const CREAM: &str = "\x1b[38;2;244;234;223m";
const MILL: &str = "\x1b[38;2;89;60;51m";
const FIRE: &str = "\x1b[38;2;255;190;120m";
const RESET: &str = "\x1b[0m";

const G_MOON: f64 = 1.62; // ускорение свободного падения на Луне, м/с²
const THRUST: f64 = 4.4;  // ускорение от двигателя, м/с²
const START_ALT: f64 = 1500.0;
const ROWS: usize = 18;

fn bar(value: f64, max: f64, width: usize, color: &str) -> String {
    let n = ((value / max).clamp(0.0, 1.0) * width as f64).round() as usize;
    format!("{}{}{}{}", color, "█".repeat(n), MILL, "░".repeat(width - n)) + RESET
}

/// длина строки на экране (без цветовых кодов)
fn visible_len(s: &str) -> usize {
    let mut n = 0;
    let mut in_esc = false;
    for ch in s.chars() {
        if ch == '\x1b' { in_esc = true; } else if in_esc { if ch == 'm' { in_esc = false; } } else { n += 1; }
    }
    n
}

fn main() {
    let mut alt = START_ALT;
    let mut v: f64 = -45.0; // минус — летим вниз
    let mut fuel = 100.0;
    let mut t = 0.0;
    let dt = 0.25;
    let lander = [" _/\\_ ", "[_АЛ_]", "/    \\"];
    print!("\x1b[2J\x1b[?25l");

    while alt > 0.0 {
        // автопилот: чем ниже, тем медленнее хотим спускаться
        let target = -(1.5 + alt * 0.045);
        let burn = v < target && fuel > 0.0;
        let a = if burn { THRUST - G_MOON } else { -G_MOON };
        v += a * dt;
        alt += v * dt;
        if burn { fuel -= 0.45; }
        t += dt;

        let row = ((1.0 - alt.max(0.0) / START_ALT) * (ROWS - 4) as f64) as usize;
        let mut out = String::from("\x1b[H");
        out += &format!("{}  ПОСАДКА НА ЛУНУ · модуль «Орёл»{}\x1b[K\n\n", SAND, RESET);
        for r in 0..ROWS {
            let mut left = String::from("          ");
            if r >= row && r < row + 3 {
                left = format!("    {}{}{}", CREAM, lander[r - row], RESET);
            } else if burn && r == row + 3 {
                left = format!("     {}{}{}", FIRE, if (t * 4.0) as i64 % 2 == 0 { "^^^^" } else { "^\"^\"" }, RESET);
            }
            let right = match r {
                1 => format!("ВЫСОТА    {:>7.1} м   {}", alt.max(0.0), bar(alt, START_ALT, 20, SAND)),
                3 => format!("СКОРОСТЬ  {:>7.1} м/с {}", v, bar(-v, 50.0, 20, SPICE)),
                5 => format!("ТОПЛИВО   {:>7.1} %   {}", fuel, bar(fuel, 100.0, 20, CREAM)),
                7 => format!("ВРЕМЯ     {:>7.1} с", t),
                9 => format!("ДВИГАТЕЛЬ {}", if burn { format!("{}ВКЛ{}", FIRE, RESET) } else { format!("{}выкл{}", MILL, RESET) }),
                _ => String::new(),
            };
            // выравниваем левую часть до 12 видимых символов
            let spaces = 12usize.saturating_sub(visible_len(&left));
            out += &format!("{}{}      {}\x1b[K\n", left, " ".repeat(spaces), right);
        }
        out += &format!("{}‾‾‾\\_/‾‾‾‾‾‾\\__/‾‾‾‾‾‾‾‾‾‾\\_/‾‾‾‾‾‾‾‾‾  Море Спокойствия{}\x1b[K\n", MILL, RESET);
        print!("{}", out);
        io::stdout().flush().unwrap();
        sleep(Duration::from_millis(55));
    }

    print!("\x1b[?25h");
    println!();
    if v.abs() < 3.0 {
        println!("{}  «Хьюстон, говорит база Спокойствия. „Орёл“ сел.»{}", CREAM, RESET);
        println!("{}  Скорость касания: {:.1} м/с — мягкая посадка!{}", SAND, v.abs(), RESET);
    } else {
        println!("{}  Слишком быстро: {:.1} м/с. Модуль разбился.{}", FIRE, v.abs(), RESET);
    }
    println!("\n{}  ФАКТЫ{}", SAND, RESET);
    println!("{}  ★ 20 июля 1969 года «Орёл» сел на Луну с Армстронгом и Олдрином.", CREAM);
    println!("  ★ Армстронг вёл модуль вручную, облетая поле валунов.");
    println!("  ★ На Луне всё весит в 6 раз меньше: g = 1,62 м/с².");
    println!("  ★ Воздуха нет, поэтому парашют не поможет — только двигатель.{}", RESET);
}
