// ╔══════════════════════════════════════════════════════════╗
//   Программа 6 из 16 · C# · «Космическая гонка»
//   Лента времени с эффектом печатной машинки + мини-тест.
//   Запуск (.NET):  dotnet new console -n Race → заменить Program.cs → dotnet run
//   Запуск (Mono):  mcs 06_csharp_space_race.cs && mono 06_csharp_space_race.exe
// ╚══════════════════════════════════════════════════════════╝
using System;
using System.Text;
using System.Threading;

class SpaceRace
{
    static void Type(string text, ConsoleColor color, int delay = 18)
    {
        Console.ForegroundColor = color;
        foreach (char ch in text) { Console.Write(ch); Thread.Sleep(delay); }
        Console.WriteLine();
        Console.ResetColor();
    }

    static readonly string[,] Events =
    {
        { "1944", "Фау-2",               "Первый рукотворный объект в космосе (≈176 км)." },
        { "1957", "Спутник-1",           "4 октября. Первый спутник Земли, ракета Р-7 Королёва." },
        { "1957", "Лайка",               "3 ноября. Первое живое существо на орбите." },
        { "1961", "Юрий Гагарин",        "12 апреля. Первый человек в космосе, 108 минут." },
        { "1963", "Валентина Терешкова", "16 июня. Первая женщина в космосе." },
        { "1965", "Алексей Леонов",      "18 марта. Первый выход в открытый космос." },
        { "1969", "Аполлон-11",          "20 июля. Армстронг и Олдрин — первые люди на Луне." },
        { "1975", "Союз — Аполлон",      "Рукопожатие на орбите: конец космической гонки." },
    };

    class Question
    {
        public string Q; public string[] A; public int Ok;
        public Question(string q, string[] a, int ok) { Q = q; A = a; Ok = ok; }
    }

    static readonly Question[] Quiz =
    {
        new Question("В каком году запустили первый спутник?", new[] { "1945", "1957", "1969" }, 1),
        new Question("Кто первым вышел в открытый космос?",   new[] { "Алексей Леонов", "Нил Армстронг", "Юрий Гагарин" }, 0),
        new Question("Сколько длился полёт Гагарина?",         new[] { "24 часа", "15 минут", "108 минут" }, 2),
    };

    static void Main()
    {
        Console.OutputEncoding = Encoding.UTF8;
        Console.Clear();
        Type("╔════════════════════════════════════════════════╗", ConsoleColor.DarkYellow, 2);
        Type("║        КОСМИЧЕСКАЯ ГОНКА: СССР против США      ║", ConsoleColor.DarkYellow, 2);
        Type("╚════════════════════════════════════════════════╝", ConsoleColor.DarkYellow, 2);
        Console.WriteLine();

        for (int i = 0; i < Events.GetLength(0); i++)
        {
            Console.ForegroundColor = ConsoleColor.DarkYellow;
            Console.Write($"  {Events[i, 0]} ");
            Console.ForegroundColor = ConsoleColor.DarkGray;
            Console.Write("──● ");
            Type(Events[i, 1].ToUpper(), ConsoleColor.White, 25);
            Console.Write("         ");
            Type(Events[i, 2], ConsoleColor.Gray, 14);
            Thread.Sleep(250);
        }

        Console.WriteLine();
        Type("Проверим, что ты запомнил!  (вводи 1, 2 или 3)", ConsoleColor.DarkYellow);
        int score = 0;
        foreach (Question item in Quiz)
        {
            string q = item.Q; string[] a = item.A; int ok = item.Ok;
            Console.WriteLine();
            Type("? " + q, ConsoleColor.White);
            for (int i = 0; i < a.Length; i++) Console.WriteLine($"   {i + 1}) {a[i]}");
            Console.Write("   Ответ: ");
            string input = Console.ReadLine() ?? "";
            if (input.Trim() == (ok + 1).ToString()) { score++; Type("   ✔ Верно!", ConsoleColor.Green); }
            else Type($"   ✘ Правильно: {a[ok]}", ConsoleColor.Red);
        }
        Console.WriteLine();
        string rank = score == 3 ? "Главный конструктор!" : score == 2 ? "Космонавт-исследователь" : "Курсант — перечитай ленту времени";
        Type($"Результат: {score} из 3 — {rank}", ConsoleColor.DarkYellow, 30);
    }
}
