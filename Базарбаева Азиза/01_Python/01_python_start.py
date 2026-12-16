# ╔══════════════════════════════════════════════════════════╗
#   Программа 1 из 16 · Python · «Старт ракеты»
#   Обратный отсчёт, взлёт с огнём и дымом, звёзды, приборы.
#   Запуск:  python 01_python_start.py
#   Клавиши: R — заново, Пробел — ускорить
# ╚══════════════════════════════════════════════════════════╝
import tkinter as tk
import random

W, H = 960, 680
BG, PACO, SPICE, SAND, MILL, CREAM = "#260808", "#4b1912", "#8c5e47", "#c8a588", "#593c33", "#f4eadf"

FACTS = [
    "Ракета летит по 3-му закону Ньютона: газы летят назад — ракета вперёд.",
    "Космос начинается на высоте 100 км — это линия Кармана.",
    "Первая космическая скорость — 7,9 км/с. Иначе спутник упадёт.",
    "В камере сгорания температура около 3 300 °C.",
    "Ракета почти на 90 % состоит из топлива.",
    "12 апреля 1961 года Юрий Гагарин сказал: «Поехали!»",
]


class Launch:
    def __init__(self, root):
        self.root = root
        self.c = tk.Canvas(root, width=W, height=H, bg=BG, highlightthickness=0)
        self.c.pack()
        root.bind("<r>", lambda e: self.reset())
        root.bind("<R>", lambda e: self.reset())
        root.bind("<space>", lambda e: setattr(self, "boost", 3))
        self.reset()
        self.tick()

    def reset(self):
        self.frame = 0
        self.count = 10
        self.alt = 0.0       # высота в «пикселях мира»
        self.v = 0.0
        self.boost = 1
        self.parts = []
        self.stars = [[random.uniform(0, W), random.uniform(0, H), random.random()] for _ in range(160)]

    # ── рисуем ракету: x — центр, y — низ корпуса ──
    def rocket(self, x, y):
        c = self.c
        c.create_polygon(x - 30, y - 70, x - 70, y + 5, x - 30, y - 5, fill=PACO, outline="")
        c.create_polygon(x + 30, y - 70, x + 70, y + 5, x + 30, y - 5, fill=PACO, outline="")
        c.create_rectangle(x - 30, y - 200, x + 30, y, fill=CREAM, outline="")
        c.create_polygon(x, y - 290, x + 30, y - 200, x - 30, y - 200, fill=SPICE, outline="", smooth=True)
        c.create_polygon(x, y - 290, x + 30, y - 200, x - 30, y - 200, fill=SPICE, outline="")
        c.create_oval(x - 16, y - 170, x + 16, y - 138, fill=BG, outline=SAND, width=5)
        c.create_rectangle(x - 30, y - 60, x + 30, y - 48, fill=SPICE, outline="")
        c.create_polygon(x - 20, y, x + 20, y, x + 26, y + 18, x - 26, y + 18, fill=MILL, outline="")
        c.create_text(x, y - 100, text="КР-1", fill=PACO, font=("Arial", 12, "bold"), angle=90)

    def tick(self):
        c = self.c
        c.delete("all")
        self.frame += 1
        launched = self.count <= 0

        # обратный отсчёт: 1 секунда ≈ 30 кадров
        if not launched and self.frame % 30 == 0:
            self.count -= 1
        if launched:
            self.v += 0.06 * self.boost
            self.alt += self.v

        # звёзды мерцают и «уезжают» вниз, когда ракета летит
        for s in self.stars:
            s[1] += self.v * 0.4 * (0.3 + s[2])
            if s[1] > H:
                s[0], s[1] = random.uniform(0, W), 0
            r = 1 + s[2] * 1.6
            col = CREAM if (self.frame // 10 + int(s[0])) % 7 else SAND
            c.create_oval(s[0] - r, s[1] - r, s[0] + r, s[1] + r, fill=col, outline="")

        # камера: ракета поднимается до y=380, дальше «едет» земля
        ground_y = H - 60 + max(0, self.alt - 220)
        rocket_y = H - 80 - min(self.alt, 220)

        if ground_y < H + 400:
            c.create_rectangle(0, ground_y, W, ground_y + 600, fill=MILL, outline="")
            c.create_rectangle(W / 2 - 120, ground_y - 20, W / 2 + 120, ground_y, fill=PACO, outline="")
            for i in range(9):  # стартовая башня
                yy = ground_y - 20 - i * 40
                c.create_rectangle(W / 2 - 150, yy - 40, W / 2 - 110, yy, outline=SAND, width=2)
                c.create_line(W / 2 - 150, yy, W / 2 - 110, yy - 40, fill=SAND, width=2)

        # частицы огня и дыма
        if self.count <= 2:
            for _ in range(6 if launched else 2):
                self.parts.append([W / 2 + random.uniform(-14, 14), rocket_y + 22,
                                   random.uniform(-1.6, 1.6), random.uniform(4, 9), 0])
        alive = []
        for p in self.parts:
            p[0] += p[2]; p[1] += p[3] + self.v * 0.5; p[4] += 1
            p[2] *= 1.04
            if p[4] < 45 and p[1] < H + 40:
                alive.append(p)
                life = p[4]
                col = CREAM if life < 6 else SAND if life < 14 else SPICE if life < 26 else MILL
                r = 4 + life * 0.7
                c.create_oval(p[0] - r, p[1] - r, p[0] + r, p[1] + r, fill=col, outline="")
        self.parts = alive

        self.rocket(W / 2, rocket_y)

        # приборы
        km = self.alt / 12
        c.create_text(30, 30, anchor="nw", fill=SAND, font=("Arial", 14, "bold"), text="ЦЕНТР УПРАВЛЕНИЯ ПОЛЁТОМ")
        c.create_text(30, 60, anchor="nw", fill=CREAM, font=("Consolas", 18),
                      text=f"ВЫСОТА:   {km:7.1f} км\nСКОРОСТЬ: {self.v * 95:7.0f} м/с")
        bar = min(km / 100, 1)
        c.create_rectangle(30, 130, 330, 146, outline=SAND, width=2)
        c.create_rectangle(30, 130, 30 + 300 * bar, 146, fill=SPICE, outline="")
        c.create_text(30, 152, anchor="nw", fill=SAND, font=("Arial", 11), text="до линии Кармана (100 км)")
        c.create_text(W - 30, 30, anchor="ne", fill=SAND, font=("Arial", 22, "bold"), text="СТАРТ РАКЕТЫ")
        c.create_text(W - 30, 62, anchor="ne", fill=SPICE, font=("Arial", 11), text="R — заново · Пробел — ускорить")

        if not launched:
            c.create_text(W / 2 + 230, H / 2 - 40, fill=CREAM, font=("Arial", 110, "bold"), text=str(self.count))
            c.create_text(W / 2 + 230, H / 2 + 40, fill=SAND, font=("Arial", 18), text="до старта")
        elif self.alt < 60:
            c.create_text(W / 2 + 230, H / 2, fill=CREAM, font=("Arial", 54, "bold"), text="ПОЕХАЛИ!")
        if km >= 100:
            c.create_text(W / 2, 220, fill=CREAM, font=("Arial", 34, "bold"), text="МЫ В КОСМОСЕ!")

        # факты внизу экрана
        fact = FACTS[(self.frame // 150) % len(FACTS)]
        c.create_rectangle(0, H - 50, W, H, fill=PACO, outline="")
        c.create_text(W / 2, H - 25, fill=CREAM, font=("Arial", 14), text="★  " + fact)

        self.root.after(33, self.tick)


root = tk.Tk()
root.title("Программа 1 · Python · Старт ракеты")
root.resizable(False, False)
Launch(root)
root.mainloop()
