// ╔══════════════════════════════════════════════════════════╗
//   Программа 4 из 16 · C++ · «Взлёт в консоли»
//   ASCII-ракета на стартовом столе, отсчёт, огонь и дым.
//   Запуск:  g++ -std=c++17 04_cpp_launch.cpp -o launch && ./launch
//   (Windows: в терминале сначала  chcp 65001)
// ╚══════════════════════════════════════════════════════════╝
#include <iostream>
#include <vector>
#include <string>
#include <thread>
#include <chrono>
#include <random>

using namespace std;

const string SAND  = "\033[38;2;200;165;136m";
const string SPICE = "\033[38;2;140;94;71m";
const string CREAM = "\033[38;2;244;234;223m";
const string MILL  = "\033[38;2;89;60;51m";
const string FIRE  = "\033[38;2;255;190;120m";
const string RESET = "\033[0m";
const int ROWS = 26;

vector<string> ROCKET = {
    "        /\\        ",
    "       /  \\       ",
    "      /____\\      ",
    "      |    |      ",
    "      | () |      ",
    "      |    |      ",
    "      | К  |      ",
    "      | Р  |      ",
    "      |    |      ",
    "     /|====|\\     ",
    "    / |    | \\    ",
    "   /__|____|__\\   ",
    "       /__\\       ",
};

mt19937 rng(42);
char flameChar() { const string f = "^*'\"`;:"; return f[rng() % f.size()]; }

void sleepMs(int ms) { this_thread::sleep_for(chrono::milliseconds(ms)); }

void draw(int rocketTop, bool fire, int count, int frame) {
    vector<string> screen(ROWS, string(60, ' '));
    string out = "\033[H";
    // звёзды
    for (int i = 0; i < 25; i++) screen[(i * 7 + frame / 6) % (ROWS - 3)][(i * 13) % 60] = (i % 3 ? '.' : '*');
    for (int r = 0; r < ROWS; r++) {
        string vis, col = SPICE;
        int ri = r - rocketTop;
        if (ri >= 0 && ri < (int)ROCKET.size()) {
            vis = string(20, ' ') + ROCKET[ri];
            col = ri < 3 ? SPICE : CREAM;
        } else if (fire && ri >= (int)ROCKET.size() && ri < (int)ROCKET.size() + 5) {
            int k = ri - ROCKET.size();
            int w = 4 - k / 2;
            vis = string(29 - w, ' ');
            for (int i = 0; i < w * 2; i++) vis += flameChar();
            col = k < 2 ? FIRE : SAND;
        } else if (r >= ROWS - 2) {
            vis = string(60, r == ROWS - 2 ? '=' : '#');
            col = MILL;
        } else {
            vis = screen[r];
        }
        // ширина строки всегда 60 видимых символов (кириллица «К», «Р» занимает 2 байта)
        int visible = 0;
        for (unsigned char ch : vis) if ((ch & 0xC0) != 0x80) visible++;
        if (visible < 60) vis += string(60 - visible, ' ');
        string line = col + vis + RESET;
        // справа — табло
        string side;
        if (r == 2) side = SAND + "  ЦЕНТР УПРАВЛЕНИЯ" + RESET;
        if (r == 4) side = count > 0 ? CREAM + "  Т-минус " + to_string(count) + " с" + RESET : FIRE + "  ПОЕХАЛИ!" + RESET;
        if (r == 6) { side = "  ["; int done = 10 - max(count, 0); side += SAND + string(done * 2, '#') + MILL + string(20 - done * 2, '-') + RESET + "]"; }
        if (r == 8 && count <= 3 && count > 0) side = SPICE + "  Зажигание двигателей..." + RESET;
        if (r == 8 && count <= 0) side = SPICE + "  Отрыв от стартового стола" + RESET;
        out += line + "   " + side + "\033[K\n";
    }
    cout << out << flush;
}

int main() {
    cout << "\033[2J\033[?25l";
    int frame = 0;
    for (int count = 10; count > 0; count--) {
        for (int f = 0; f < 5; f++, frame++) { draw(ROWS - 2 - ROCKET.size(), count <= 3, count, frame); sleepMs(100); }
    }
    for (int top = ROWS - 2 - ROCKET.size(); top > -(int)ROCKET.size() - 6; top--, frame++) {
        draw(top, true, 0, frame);
        sleepMs(max(40, 160 - (ROWS - top) * 6));
    }
    cout << "\033[2J\033[H\033[?25h";
    cout << SAND << "  ╔════════════════════════════════════════════╗\n"
         << "  ║        РАКЕТА УСПЕШНО ВЫШЛА В КОСМОС       ║\n"
         << "  ╚════════════════════════════════════════════╝\n" << RESET << CREAM
         << "  ★ Ракета летит по 3-му закону Ньютона.\n"
         << "  ★ Через ≈ 2,5 мин отделяется первая ступень.\n"
         << "  ★ Через ≈ 9 мин ракета уже на орбите — скорость 7,9 км/с.\n"
         << "  ★ Самая первая жидкостная ракета (Годдард, 1926) летела 2,5 с.\n" << RESET;
    return 0;
}
