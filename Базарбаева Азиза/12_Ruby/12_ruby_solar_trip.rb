# ╔══════════════════════════════════════════════════════════╗
#   Программа 12 из 16 · Ruby · «Путешествие по Солнечной системе»
#   Ракета летит от Земли к Луне, Марсу и дальше, а счётчик
#   показывает, сколько дней на самом деле летели аппараты.
#   Запуск:  ruby 12_ruby_solar_trip.rb
# ╚══════════════════════════════════════════════════════════╝
SAND  = "\e[38;2;200;165;136m"
SPICE = "\e[38;2;140;94;71m"
CREAM = "\e[38;2;244;234;223m"
MILL  = "\e[38;2;89;60;51m"
RESET = "\e[0m"

Stop = Struct.new(:name, :symbol, :days, :mission, :fact)

STOPS = [
  Stop.new("Луна",   "◐", 3,    "«Аполлон-11», 1969",    "до Луны 384 400 км"),
  Stop.new("Марс",   "●", 203,  "марсоход Perseverance", "Марс — в 1,5 раза дальше от Солнца, чем Земля"),
  Stop.new("Юпитер", "◉", 1797, "зонд «Юнона»",          "в Юпитер поместится 1 300 Земель"),
  Stop.new("Сатурн", "◎", 2455, "зонд «Кассини»",        "кольца Сатурна — изо льда и камней"),
  Stop.new("Плутон", "·", 3463, "зонд New Horizons",     "сигнал от Плутона идёт до Земли ≈ 4,5 часа"),
]

WIDTH = 64

def track(pos, upto)
  line = MILL + "─" * WIDTH + RESET
  marks = { 0 => "#{SAND}⊕#{RESET}" }
  STOPS.each_with_index { |s, i| marks[(i + 1) * WIDTH / STOPS.size - 1] = (i < upto ? SAND : SPICE) + s.symbol + RESET }
  cells = Array.new(WIDTH) { |i| marks[i] || (i < pos ? "#{SPICE}·#{RESET}" : "#{MILL}─#{RESET}") }
  cells[pos] = "#{CREAM}➤#{RESET}" if pos < WIDTH
  "  " + cells.join
end

def labels
  row = Array.new(WIDTH + 8, " ")
  "Земля".chars.each_with_index { |c, i| row[2 + i] = c }
  STOPS.each_with_index do |s, i|
    x = 2 + (i + 1) * WIDTH / STOPS.size - 1 - s.name.length / 2
    s.name.chars.each_with_index { |c, k| row[x + k] = c if x + k < row.size }
  end
  "#{SPICE}#{row.join}#{RESET}"
end

print "\e[2J\e[?25l"
pos = 0
STOPS.each_with_index do |stop, i|
  target = (i + 1) * WIDTH / STOPS.size - 1
  start = pos
  while pos <= target
    progress = target == start ? 1.0 : (pos - start).to_f / (target - start)
    days = (progress * stop.days).round
    print "\e[H"
    puts "#{SAND}  ПУТЕШЕСТВИЕ ПО СОЛНЕЧНОЙ СИСТЕМЕ#{RESET}\e[K"
    puts "\e[K"
    puts track(pos, i) + "\e[K"
    puts labels + "\e[K"
    puts "\e[K"
    puts "  #{CREAM}Летим к: #{SAND}#{stop.name}#{RESET}\e[K"
    puts "  #{CREAM}В пути:  #{SAND}#{days} дн.#{RESET} #{SPICE}(≈ #{(days / 365.0).round(1).to_s.sub(".", ",")} года)#{RESET}\e[K"
    puts "  #{CREAM}Кто летел: #{stop.mission}#{RESET}\e[K"
    puts "  #{SPICE}★ #{stop.fact}#{RESET}\e[K"
    pos += 1
    sleep 0.07
  end
  pos = target
  sleep 1.0
end

print "\e[?25h\n"
puts "#{SAND}  СКОЛЬКО ЛЕТЕЛИ НАСТОЯЩИЕ АППАРАТЫ#{RESET}"
STOPS.each do |s|
  bar = "█" * [1, (Math.log10(s.days) * 9).round].max
  printf("  %s%-8s%s %s%-34s%s %s%5d дн.%s\n", CREAM, s.name, RESET, SAND, bar, RESET, SPICE, s.days, RESET)
  sleep 0.3
end
puts "\n#{CREAM}  Шкала логарифмическая: каждый шаг — в разы дальше.#{RESET}"
puts "#{SAND}  ★ Чем дальше планета, тем больше нужна скорость и тем дольше полёт.#{RESET}"
