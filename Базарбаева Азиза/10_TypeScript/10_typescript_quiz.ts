// ╔══════════════════════════════════════════════════════════╗
//   Программа 10 из 16 · TypeScript · «Ракетная викторина»
//   8 вопросов, ответы перемешиваются, ведётся счёт,
//   в конце — звание от «Курсанта» до «Главного конструктора».
//   Запуск:  npx tsc --target es2020 10_typescript_quiz.ts && node 10_typescript_quiz.js
// ╚══════════════════════════════════════════════════════════╝
declare const require: any;
declare const process: any;

const readline = require("readline");

const C = {
  sand: "\x1b[38;2;200;165;136m",
  spice: "\x1b[38;2;140;94;71m",
  cream: "\x1b[38;2;244;234;223m",
  good: "\x1b[38;2;170;210;140m",
  bad: "\x1b[38;2;230;120;100m",
  reset: "\x1b[0m",
};

interface Question {
  text: string;
  right: string;
  wrong: string[];
  why: string;
}

const QUESTIONS: Question[] = [
  { text: "Какой закон Ньютона объясняет полёт ракеты?", right: "Третий", wrong: ["Первый", "Второй"],
    why: "Действие равно противодействию: газы назад — ракета вперёд." },
  { text: "Где начинается космос?", right: "На высоте 100 км", wrong: ["На высоте 10 км", "На высоте 1000 км"],
    why: "Это линия Кармана." },
  { text: "Кто вывел главную формулу ракетного движения?", right: "Циолковский", wrong: ["Эйнштейн", "Королёв"],
    why: "Константин Циолковский, 1903 год." },
  { text: "Первая космическая скорость равна…", right: "7,9 км/с", wrong: ["340 м/с", "300 000 км/с"],
    why: "С такой скоростью тело не падает на Землю, а летит по орбите." },
  { text: "Зачем ракете окислитель (жидкий кислород)?", right: "В космосе нет воздуха для горения",
    wrong: ["Чтобы охлаждать двигатель", "Чтобы дышал экипаж"], why: "Без кислорода топливо не горит." },
  { text: "Кто первым полетел в космос?", right: "Юрий Гагарин", wrong: ["Нил Армстронг", "Алексей Леонов"],
    why: "12 апреля 1961 года, корабль «Восток-1»." },
  { text: "Зачем ракете несколько ступеней?", right: "Сбросить пустые баки и стать легче",
    wrong: ["Чтобы было красиво", "Чтобы лететь медленнее"], why: "Меньше масса — больше скорость." },
  { text: "Какая ракета доставила людей к Луне?", right: "Сатурн V", wrong: ["Восток", "Falcon 9"],
    why: "Программа «Аполлон», 1969–1972." },
];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const lines: string[] = [];
let waiting: ((s: string) => void) | null = null;
rl.on("line", (l: string) => { if (waiting) { const w = waiting; waiting = null; w(l); } else lines.push(l); });
function ask(prompt: string): Promise<string> {
  process.stdout.write(prompt);
  return new Promise((res) => { if (lines.length) res(lines.shift() as string); else waiting = res; });
}

function rocketBar(score: number, total: number): string {
  const pos = Math.round((score / total) * 30);
  return C.spice + "Земля " + "·".repeat(pos) + C.cream + "🚀" + C.spice + "·".repeat(30 - pos) + " Космос" + C.reset;
}

async function main(): Promise<void> {
  console.clear();
  console.log(C.sand + "  ╔════════════════════════════════════╗");
  console.log("  ║        РАКЕТНАЯ  ВИКТОРИНА         ║");
  console.log("  ╚════════════════════════════════════╝" + C.reset);
  console.log(C.cream + "  Каждый верный ответ поднимает ракету выше!\n" + C.reset);

  let score = 0;
  for (const [n, q] of shuffle(QUESTIONS).entries()) {
    const options = shuffle([q.right, ...q.wrong]);
    console.log(C.sand + `  Вопрос ${n + 1}/${QUESTIONS.length}: ` + C.cream + q.text + C.reset);
    options.forEach((o, i) => console.log(`     ${i + 1}) ${o}`));
    const answer = (await ask("  Твой ответ (1–3): ")).trim();
    if (options[Number(answer) - 1] === q.right) {
      score++;
      console.log(C.good + "  ✔ Верно! " + C.reset + q.why);
    } else {
      console.log(C.bad + `  ✘ Неверно. Правильно: ${q.right}. ` + C.reset + q.why);
    }
    console.log("  " + rocketBar(score, QUESTIONS.length) + "\n");
  }
  const rank = score === 8 ? "Главный конструктор" : score >= 6 ? "Космонавт" : score >= 4 ? "Инженер стартовой площадки" : "Курсант";
  console.log(C.sand + `  ИТОГ: ${score} из ${QUESTIONS.length}. Твоё звание — «${rank}»!` + C.reset);
  rl.close();
}

main();
