// ╔══════════════════════════════════════════════════════════╗
//   Программа 7 из 16 · Go · «Звёздный полёт»
//   3D-поле звёзд летит навстречу ракете, а внизу —
//   расстояния в космосе и сколько до них лететь.
//   Запуск:  go run 07_go_warp.go
// ╚══════════════════════════════════════════════════════════╝
package main

import (
	"fmt"
	"math/rand"
	"strings"
	"time"
)

const (
	W, H  = 78, 22
	sand  = "\033[38;2;200;165;136m"
	spice = "\033[38;2;140;94;71m"
	cream = "\033[38;2;244;234;223m"
	mill  = "\033[38;2;89;60;51m"
	reset = "\033[0m"
)

type star struct{ x, y, z float64 }

var places = []struct{ name, dist, time string }{
	{"Луна", "384 400 км", "≈ 3 дня (как «Аполлон»)"},
	{"Марс", "от 55 млн км", "≈ 7 месяцев"},
	{"Юпитер", "≈ 630 млн км", "≈ 5 лет (зонд «Юнона»)"},
	{"Плутон", "≈ 5 млрд км", "≈ 9,5 года (New Horizons)"},
	{"Ближайшая звезда", "4,2 светового года", "≈ 75 000 лет со скоростью «Вояджера»"},
}

var ship = []string{
	`    /\    `,
	`   |()|   `,
	`  /|  |\  `,
	`   ''''   `,
}

func main() {
	stars := make([]star, 160)
	for i := range stars {
		stars[i] = star{rand.Float64()*2 - 1, rand.Float64()*2 - 1, rand.Float64()}
	}
	fmt.Print("\033[2J\033[?25l")
	defer fmt.Print("\033[?25h" + reset)

	frames := 260
	for f := 0; f < frames; f++ {
		grid := make([][]string, H)
		for r := range grid {
			grid[r] = make([]string, W)
			for c := range grid[r] {
				grid[r][c] = " "
			}
		}
		speed := 0.004 + float64(f)*0.00012
		for i := range stars {
			s := &stars[i]
			s.z -= speed
			if s.z <= 0.02 {
				*s = star{rand.Float64()*2 - 1, rand.Float64()*2 - 1, 1}
			}
			sx := int(s.x/s.z*W/2) + W/2
			sy := int(s.y/s.z*H/2) + H/2
			if sx >= 0 && sx < W && sy >= 0 && sy < H {
				switch {
				case s.z < 0.2:
					grid[sy][sx] = cream + "@" + reset
				case s.z < 0.45:
					grid[sy][sx] = sand + "*" + reset
				case s.z < 0.7:
					grid[sy][sx] = spice + "+" + reset
				default:
					grid[sy][sx] = mill + "." + reset
				}
			}
		}
		// ракета в центре
		for r, line := range ship {
			for c, ch := range line {
				if ch != ' ' {
					col := cream
					if r == 3 {
						col = sand
					}
					grid[H/2-2+r][W/2-5+c] = col + string(ch) + reset
				}
			}
		}
		var b strings.Builder
		b.WriteString("\033[H")
		b.WriteString(sand + "  ЗВЁЗДНЫЙ ПОЛЁТ" + spice + fmt.Sprintf("   скорость ×%d", 1+f/20) + reset + "\033[K\n")
		for _, row := range grid {
			b.WriteString(strings.Join(row, "") + "\033[K\n")
		}
		p := places[(f/52)%len(places)]
		b.WriteString(fmt.Sprintf("%s  ★ %s%s — %s, лететь %s\033[K\n", sand, cream, p.name, p.dist, p.time))
		fmt.Print(b.String())
		time.Sleep(45 * time.Millisecond)
	}
	fmt.Print("\033[2J\033[H")
	fmt.Println(sand + "  КАК ДАЛЕКО МОЖНО УЛЕТЕТЬ?" + reset)
	fmt.Println(mill + "  " + strings.Repeat("─", 62) + reset)
	for _, p := range places {
		fmt.Printf("  %s%-18s%s %-20s %s%s%s\n", cream, p.name, spice, p.dist, sand, p.time, reset)
		time.Sleep(300 * time.Millisecond)
	}
	fmt.Println(mill + "  " + strings.Repeat("─", 62) + reset)
	fmt.Println(cream + "  «Вояджер-1» летит с 1977 года и уже покинул Солнечную систему." + reset)
}
