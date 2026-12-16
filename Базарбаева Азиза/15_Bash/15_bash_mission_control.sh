#!/usr/bin/env bash
# ╔══════════════════════════════════════════════════════════╗
#   Программа 15 из 16 · Bash · «Центр управления полётом»
#   Опрос служб «Готов / Не готов», затем финальный отсчёт
#   с полосой прогресса и старт.
#   Запуск:  bash 15_bash_mission_control.sh
#   (Windows: Git Bash или WSL)
# ╚══════════════════════════════════════════════════════════╝
SAND=$'\e[38;2;200;165;136m'
SPICE=$'\e[38;2;140;94;71m'
CREAM=$'\e[38;2;244;234;223m'
MILL=$'\e[38;2;89;60;51m'
GOOD=$'\e[38;2;170;210;140m'
RESET=$'\e[0m'

SPIN='|/-\'
STATIONS=(
  "Метеослужба:погода в норме, ветер 5 м/с"
  "Топливо:баки заправлены, кислород −183 °C"
  "Двигатели:давление в камерах в норме"
  "Навигация:курс на орбиту рассчитан"
  "Связь:сигнал с кораблём устойчивый"
  "Экипаж:космонавты на борту, пристёгнуты"
  "Стартовый стол:фермы обслуживания отведены"
)

printf '\e[2J\e[H\e[?25l'
trap 'printf "\e[?25h"' EXIT

echo "${SAND}  ╔════════════════════════════════════════════════╗"
echo "  ║       ЦЕНТР УПРАВЛЕНИЯ ПОЛЁТОМ · ОПРОС СЛУЖБ    ║"
echo "  ╚════════════════════════════════════════════════╝${RESET}"
echo "${CREAM}  Перед стартом каждая служба отвечает: ГОТОВ или НЕ ГОТОВ.${RESET}"
echo

for entry in "${STATIONS[@]}"; do
  name="${entry%%:*}"
  info="${entry#*:}"
  for i in $(seq 1 12); do
    printf "\r  ${SPICE}%s${RESET} ${MILL}проверка:${RESET} %s\e[K" "${SPIN:i%4:1}" "$name"
    sleep 0.06
  done
  printf "\r  ${GOOD}✔ ГОТОВ${RESET}  ${CREAM}%s${RESET} ${SPICE}— %s${RESET}\e[K\n" "$name" "$info"
  sleep 0.15
done

echo
echo "${SAND}  Все службы готовы. Начинаем отсчёт!${RESET}"
echo

for t in $(seq 10 -1 1); do
  done_part=$(( (10 - t) * 3 ))
  bar="$(printf '%*s' "$done_part" '' | tr ' ' '#')$(printf '%*s' $((30 - done_part)) '' | tr ' ' '-')"
  case $t in
    8) msg="переход на бортовое питание" ;;
    5) msg="ключ на старт" ;;
    3) msg="зажигание" ;;
    1) msg="подъём!" ;;
    *) msg="" ;;
  esac
  printf "\r  ${CREAM}Т-минус %2d${RESET}  [${SAND}%s${RESET}]  ${SPICE}%s${RESET}\e[K" "$t" "$bar" "$msg"
  sleep 0.8
done
printf "\r  ${GOOD}СТАРТ!${RESET}     [${SAND}%s${RESET}]\e[K\n\n" "$(printf '%*s' 30 '' | tr ' ' '#')"

# маленькая ракета улетает вверх: каждый кадр — ровно 12 строк,
# после кадра курсор поднимается на 12 строк назад и рисует следующий
ROCKET=("    /\\" "   |()|" "  /|  |\\" "   ^^^^")
for h in $(seq 8 -1 0); do
  for i in $(seq 1 "$h"); do printf '\e[K\n'; done
  for line in "${ROCKET[@]}"; do printf '\e[K          %s%s%s\n' "$CREAM" "$line" "$RESET"; done
  for i in $(seq 1 $((8 - h))); do printf '\e[K\n'; done
  [ "$h" -gt 0 ] && printf '\e[12A'
  sleep 0.12
done
echo

echo "${SAND}  ФАКТЫ${RESET}"
echo "${CREAM}  ★ Команда «Ключ на старт» — одна из последних перед пуском.${RESET}"
echo "${CREAM}  ★ «Поехали!» — Гагарин сказал это в момент старта 12 апреля 1961 года.${RESET}"
echo "${CREAM}  ★ Если хоть одна служба «не готова» — старт переносят.${RESET}"
