/* ╔══════════════════════════════════════════════════════════╗
     Программа 5 из 16 · C · «Калькулятор Циолковского»
     Считает, сможет ли ракета выйти на орбиту:
         Δv = w · ln(M0 / M1)
     Сначала — 4 готовых примера с анимацией, потом свой расчёт.
     Запуск:  gcc 05_c_tsiolkovsky.c -o tsiol -lm && ./tsiol
   ╚══════════════════════════════════════════════════════════╝ */
#include <stdio.h>
#include <math.h>
#include <string.h>
#ifdef _WIN32
#include <windows.h>
#define SLEEP_MS(x) Sleep(x)
#else
#include <unistd.h>
#define SLEEP_MS(x) usleep((x) * 1000)
#endif

#define SAND  "\033[38;2;200;165;136m"
#define SPICE "\033[38;2;140;94;71m"
#define CREAM "\033[38;2;244;234;223m"
#define MILL  "\033[38;2;89;60;51m"
#define GOOD  "\033[38;2;170;210;140m"
#define BAD   "\033[38;2;230;120;100m"
#define RESET "\033[0m"

#define ORBIT_DV 9400.0   /* нужно ≈ 9,4 км/с: 7,9 км/с + потери на гравитацию и воздух */

typedef struct { const char *name; double w, m0, m1; } Case;

void calc(const char *name, double w, double m0, double m1) {
    double dv = w * log(m0 / m1);
    double fuel = (m0 - m1) / m0 * 100.0;
    printf("\n" SAND "▶ %s" RESET "\n", name);
    printf(CREAM "  скорость газов w = %.0f м/с,  M0 = %.0f т,  M1 = %.0f т,  топливо = %.0f %%\n" RESET, w, m0, m1, fuel);
    /* анимация: топливо сгорает, скорость растёт */
    int steps = 30;
    for (int i = 0; i <= steps; i++) {
        double m = m0 - (m0 - m1) * i / steps;
        double v = w * log(m0 / m);
        int bar = (int)(v / ORBIT_DV * 40); if (bar > 40) bar = 40;
        int tank = 20 - 20 * i / steps;
        printf("\r  бак [" SPICE);
        for (int k = 0; k < 20; k++) printf(k < tank ? "█" : " ");
        printf(RESET "]  скорость [" SAND);
        for (int k = 0; k < 40; k++) printf(k < bar ? "█" : (k == 39 ? "|" : "·"));
        printf(RESET "] %5.0f м/с", v);
        fflush(stdout);
        SLEEP_MS(60);
    }
    printf("\n  Δv = %.0f м/с → ", dv);
    if (dv >= ORBIT_DV) printf(GOOD "хватит, чтобы выйти на орбиту!\n" RESET);
    else printf(BAD "не хватит: нужно ≈ %.0f м/с (не хватает %.0f)\n" RESET, ORBIT_DV, ORBIT_DV - dv);
    SLEEP_MS(500);
}

int main(void) {
#ifdef _WIN32
    SetConsoleOutputCP(65001);
#endif
    printf("\033[2J\033[H");
    printf(SAND "╔══════════════════════════════════════════════════════╗\n");
    printf("║   ФОРМУЛА ЦИОЛКОВСКОГО (1903)   Δv = w · ln(M0/M1)   ║\n");
    printf("╚══════════════════════════════════════════════════════╝\n" RESET);
    printf(CREAM "  Δv — прирост скорости, w — скорость вылета газов,\n");
    printf("  M0 — масса с топливом, M1 — масса без топлива.\n");
    printf("  Чтобы выйти на орбиту, нужно примерно 9 400 м/с.\n" RESET);

    Case cases[] = {
        {"Пороховая ракета (мало топлива)", 2000, 100, 60},
        {"Керосин + кислород, 80 % топлива", 3300, 100, 20},
        {"Водород + кислород, 85 % топлива", 4400, 100, 15},
        {"Керосин, 95 % топлива — почти одни баки", 3300, 100, 5},
    };
    for (int i = 0; i < 4; i++) {
        calc(cases[i].name, cases[i].w, cases[i].m0, cases[i].m1);
    }

    printf("\n" SPICE "Теперь твоя ракета! (Enter — пропустить)\n" RESET);
    char buf[64]; double w, m0, m1;
    printf("  Скорость газов w, м/с (например 3000): ");
    if (fgets(buf, sizeof buf, stdin) && sscanf(buf, "%lf", &w) == 1) {
        printf("  Масса с топливом M0, т: ");
        if (fgets(buf, sizeof buf, stdin) && sscanf(buf, "%lf", &m0) == 1) {
            printf("  Масса без топлива M1, т: ");
            if (fgets(buf, sizeof buf, stdin) && sscanf(buf, "%lf", &m1) == 1 && m1 > 0 && m0 > m1)
                calc("Твоя ракета", w, m0, m1);
            else printf(BAD "  M1 должна быть больше 0 и меньше M0.\n" RESET);
        }
    }
    printf("\n" SAND "Вывод:" CREAM " одноступенчатой ракете очень трудно выйти на орбиту —\n"
           "поэтому ракеты делают многоступенчатыми (идея Циолковского, 1929).\n" RESET);
    return 0;
}
