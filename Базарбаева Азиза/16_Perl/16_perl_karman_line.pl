#!/usr/bin/env perl
# ╔══════════════════════════════════════════════════════════╗
#   Программа 16 из 16 · Perl · «Сквозь атмосферу к линии Кармана»
#   Ракета поднимается от 0 до 120 км. На шкале видны слои
#   атмосферы, температура и давление воздуха на каждой высоте.
#   Запуск:  perl 16_perl_karman_line.pl
# ╚══════════════════════════════════════════════════════════╝
use strict;
use warnings;
use utf8;
use Time::HiRes qw(sleep);
binmode STDOUT, ':encoding(UTF-8)';

my $SAND  = "\e[38;2;200;165;136m";
my $SPICE = "\e[38;2;140;94;71m";
my $CREAM = "\e[38;2;244;234;223m";
my $MILL  = "\e[38;2;89;60;51m";
my $RESET = "\e[0m";

# слои: нижняя граница, верхняя граница, название, факт
my @layers = (
    [0,   12,  'Тропосфера',  'здесь облака, погода и самолёты'],
    [12,  50,  'Стратосфера', 'озоновый слой защищает от ультрафиолета'],
    [50,  80,  'Мезосфера',   'здесь сгорают метеоры — «падающие звёзды»'],
    [80,  100, 'Термосфера',  'воздуха почти нет, небо чёрное'],
    [100, 121, 'КОСМОС',      'линия Кармана пройдена — мы в космосе!'],
);

# примерная температура воздуха на высоте (°C)
sub temp {
    my $h = shift;
    return 15 - 6.5 * $h            if $h < 11;
    return -56                      if $h < 20;
    return -56 + ($h - 20) * 2.8    if $h < 50;
    return -2 - ($h - 50) * 2.9     if $h < 85;
    return -90 + ($h - 85) * 8;
}

sub layer_of {
    my $h = shift;
    for my $l (@layers) { return $l if $h >= $l->[0] && $h < $l->[1] }
    return $layers[-1];
}

my $ROWS = 24;                   # 1 строка = 5 км
print "\e[2J\e[?25l";
for (my $h = 0; $h <= 120; $h += 1) {
    my $out = "\e[H$SAND  СКВОЗЬ АТМОСФЕРУ К ЛИНИИ КАРМАНА$RESET\e[K\n\e[K\n";
    for my $r (reverse 0 .. $ROWS) {
        my $km = $r * 5;
        my $l = layer_of($km);
        my $label = '';
        $label = "$MILL┄┄┄┄┄┄ $SAND 100 км · ЛИНИЯ КАРМАНА$RESET" if $km == 100;
        my %names = (5 => 'Тропосфера', 30 => 'Стратосфера', 65 => 'Мезосфера', 90 => 'Термосфера', 110 => 'КОСМОС');
        $label ||= "$SPICE $names{$km}$RESET" if exists $names{$km};
        my $rocket = (int($h / 5) == $r) ? "$CREAM ▲ $RESET" : '   ';
        my $color = $km >= 100 ? $MILL : $km >= 80 ? $SPICE : $km >= 50 ? $SPICE : $SAND;
        my $fill = $km <= $h ? "$color██$RESET" : "$MILL░░$RESET";
        $out .= sprintf("  %s%4d км%s │%s%s│ %s\e[K\n", $MILL, $km, $RESET, $fill, $rocket, $label);
    }
    my $l = layer_of($h);
    my $pressure = 1013 * exp(-$h / 7.6);
    $out .= "\e[K\n";
    $out .= sprintf("  %sВысота:%s %3d км   %sТемпература:%s %4.0f °C   %sДавление:%s %s\e[K\n",
        $SAND, $CREAM, $h, $SAND, $CREAM, temp($h), $SAND, $CREAM,
        $pressure >= 1 ? sprintf('%.0f гПа', $pressure) : $pressure >= 0.01 ? sprintf('%.2f гПа', $pressure) : sprintf('%.1e гПа', $pressure));
    $out .= sprintf("  %sСлой:%s %s %s— %s%s\e[K\n", $SAND, $CREAM, $l->[2], $SPICE, $l->[3], $RESET);
    print $out;
    sleep($h < 100 ? 0.09 : 0.15);
}
print "\e[?25h\n";
print "$SAND  ФАКТЫ$RESET\n";
print "$CREAM  ★ Граница космоса — 100 км. Её назвали в честь учёного Теодора фон Кармана.\n";
print "  ★ На высоте 100 км давление воздуха в миллион раз меньше, чем у земли.\n";
print "  ★ Ракета проходит атмосферу всего за 2–3 минуты.$RESET\n";
