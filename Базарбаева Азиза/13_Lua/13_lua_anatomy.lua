-- ╔══════════════════════════════════════════════════════════╗
--   Программа 13 из 16 · Lua · «Ракета в разрезе»
--   Ракета рисуется сверху вниз, затем по очереди появляются
--   подписи всех её частей со стрелками и пояснениями.
--   Запуск:  lua 13_lua_anatomy.lua
-- ╚══════════════════════════════════════════════════════════╝
local SAND  = "\27[38;2;200;165;136m"
local SPICE = "\27[38;2;140;94;71m"
local CREAM = "\27[38;2;244;234;223m"
local MILL  = "\27[38;2;89;60;51m"
local RESET = "\27[0m"

local function sleep(sec)                 -- пауза без внешних библиотек
  local t = os.clock() + sec
  while os.clock() < t do end
end

local function at(row, col, text)         -- печать в нужной строке и колонке
  io.write(string.format("\27[%d;%dH%s", row, col, text))
  io.flush()
end

local rocket = {
  { "             /\\           ", SPICE },
  { "            /  \\          ", SPICE },
  { "           / ** \\         ", SPICE },
  { "          /______\\        ", SPICE },
  { "          |::::::|        ", MILL  },
  { "          |      |        ", SAND  },
  { "          |  O2  |        ", SAND  },
  { "          |      |        ", SAND  },
  { "          |------|        ", MILL  },
  { "          |      |        ", SPICE },
  { "          | КЕР. |        ", SPICE },
  { "          |      |        ", SPICE },
  { "          |------|        ", MILL  },
  { "         /| [##] |\\       ", CREAM },
  { "        / |______| \\      ", CREAM },
  { "       /__/  ||  \\__\\     ", CREAM },
  { "            /__\\          ", MILL  },
}

local TOP = 4
local parts = {
  { 2,  "Головной обтекатель",  "Защищает спутник от воздуха при взлёте" },
  { 5,  "Приборный отсек",      "«Мозг» ракеты: компьютер и датчики" },
  { 7,  "Бак окислителя",       "Жидкий кислород при −183 °C" },
  { 11, "Бак горючего",         "Керосин, водород или метан" },
  { 14, "Двигатель и насосы",   "Подают топливо в камеру сгорания" },
  { 16, "Стабилизаторы",        "Не дают ракете кувыркаться" },
  { 17, "Сопло",                "Разгоняет газы до 3–4,5 км/с" },
}

io.write("\27[2J\27[?25l")
at(1, 3, SAND .. "РАКЕТА В РАЗРЕЗЕ" .. RESET .. SPICE .. "   · из чего она состоит" .. RESET)

for i, line in ipairs(rocket) do
  at(TOP + i - 1, 3, line[2] .. line[1] .. RESET)
  sleep(0.08)
end

for _, p in ipairs(parts) do
  local row = TOP + p[1] - 1
  local arrow = MILL .. string.rep("─", 6) .. "▸ " .. RESET
  at(row, 26, "")
  for k = 1, 6 do at(row, 25 + k, MILL .. "─" .. RESET); sleep(0.03) end
  at(row, 32, MILL .. "▸ " .. RESET .. SAND .. p[2] .. RESET)
  sleep(0.25)
  at(row, 34 + utf8.len(p[2]) + 1, SPICE .. "— " .. p[3] .. RESET)
  sleep(0.6)
end

at(TOP + #rocket + 1, 3, CREAM .. "★ Почти 90 % объёма ракеты — это баки с топливом." .. RESET)
at(TOP + #rocket + 2, 3, CREAM .. "★ Горючее и окислитель смешиваются только в камере сгорания." .. RESET)
at(TOP + #rocket + 4, 1, "\27[?25h")
