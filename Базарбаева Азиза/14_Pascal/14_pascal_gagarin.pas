{ ╔══════════════════════════════════════════════════════════╗
    Программа 14 из 16 · Pascal · «Полёт Гагарина»
    12 апреля 1961 года: 108 минут полёта за 20 секунд.
    Корабль облетает Землю, справа появляются события по часам.
    Запуск:  fpc 14_pascal_gagarin.pas  →  ./14_pascal_gagarin
  ╚══════════════════════════════════════════════════════════╝ }
program Gagarin;

uses SysUtils;

const
  SAND  = #27'[38;2;200;165;136m';
  SPICE = #27'[38;2;140;94;71m';
  CREAM = #27'[38;2;244;234;223m';
  MILL  = #27'[38;2;89;60;51m';
  RESET = #27'[0m';
  CX = 22; CY = 13;          { центр Земли на экране }
  RX = 15; RY = 7;           { радиусы орбиты (символы вытянуты по высоте) }
  EVENTS_COUNT = 8;

type
  TEvent = record
    minute: Integer;          { минуты от 09:00 по московскому времени }
    text: string;
  end;

const
  Events: array[1..EVENTS_COUNT] of TEvent = (
    (minute: 7;   text: '09:07  Старт с Байконура. «Поехали!»'),
    (minute: 9;   text: '09:09  Отделились боковые блоки 1-й ступени'),
    (minute: 12;  text: '09:12  Отделился центральный блок'),
    (minute: 18;  text: '09:18  «Восток-1» на орбите'),
    (minute: 50;  text: '≈09:50 Невесомость: записи в бортжурнал'),
    (minute: 85;  text: '10:25  Включён тормозной двигатель'),
    (minute: 95;  text: '10:35  Спускаемый аппарат идёт к Земле'),
    (minute: 115; text: '10:55  Приземление в Саратовской области')
  );

procedure GotoXY(x, y: Integer);
begin
  Write(#27'[', y, ';', x, 'H');
end;

procedure DrawEarth;
var x, y: Integer; dx, dy: Real;
begin
  for y := CY - 4 to CY + 4 do
    for x := CX - 9 to CX + 9 do
    begin
      dx := (x - CX) / 9; dy := (y - CY) / 4;
      if dx * dx + dy * dy <= 1 then
      begin
        GotoXY(x, y);
        if ((x * 7 + y * 3) mod 5 = 0) then Write(MILL, '#', RESET)
        else Write(SPICE, '.', RESET);
      end;
    end;
  GotoXY(CX - 2, CY); Write(SAND, 'ЗЕМЛЯ', RESET);
end;

function OrbitX(a: Real): Integer; begin OrbitX := CX + Round(RX * Cos(a)); end;
function OrbitY(a: Real): Integer; begin OrbitY := CY + Round(RY * Sin(a)); end;

var
  m, i, shown, ox, oy, nx, ny: Integer;
  angle: Real;
begin
  Write(#27'[2J'#27'[?25l');
  GotoXY(3, 1); Write(SAND, 'ПОЛЁТ ЮРИЯ ГАГАРИНА · 12 АПРЕЛЯ 1961', RESET);
  GotoXY(3, 2); Write(SPICE, 'корабль «Восток-1» · один виток вокруг Земли', RESET);
  { пунктир орбиты }
  for i := 0 to 59 do
  begin
    angle := i / 60 * 2 * Pi;
    GotoXY(OrbitX(angle), OrbitY(angle)); Write(MILL, '·', RESET);
  end;
  DrawEarth;

  shown := 0; ox := 0; oy := 0;
  for m := 7 to 115 do
  begin
    { корабль: от старта (слева) за полёт делает почти полный круг }
    angle := Pi + (m - 7) / 108 * 2 * Pi;
    nx := OrbitX(angle); ny := OrbitY(angle);
    if ox > 0 then begin GotoXY(ox, oy); Write(SPICE, '·', RESET); end;
    GotoXY(nx, ny); Write(CREAM, '@', RESET);
    ox := nx; oy := ny;

    GotoXY(44, 4);
    Write(SAND, 'Время: ', CREAM, Format('%.2d:%.2d', [9 + m div 60, m mod 60]), RESET,
          SPICE, '   в полёте ', m - 7, ' мин ', RESET, #27'[K');
    while (shown < EVENTS_COUNT) and (Events[shown + 1].minute <= m) do
    begin
      Inc(shown);
      GotoXY(44, 5 + shown * 2);
      Write(SAND, '● ', CREAM, Events[shown].text, RESET);
    end;
    Sleep(170);
  end;

  GotoXY(3, 23);
  Write(SAND, '★ Полёт длился 108 минут. Гагарину было 27 лет.', RESET);
  GotoXY(3, 24);
  Write(SAND, '★ С тех пор 12 апреля — День космонавтики.', RESET, #27'[?25h');
  Writeln;
end.
