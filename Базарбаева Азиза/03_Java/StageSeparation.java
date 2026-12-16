// ╔══════════════════════════════════════════════════════════╗
//   Программа 3 из 16 · Java · «Разделение ступеней»
//   Ракета летит, ступени отделяются, обтекатель раскрывается,
//   спутник раскрывает солнечные батареи.
//   Запуск:  javac StageSeparation.java  →  java StageSeparation
//   Клавиша R — заново
// ╚══════════════════════════════════════════════════════════╝
import javax.swing.*;
import java.awt.*;
import java.awt.event.*;
import java.awt.geom.*;
import java.util.Random;

public class StageSeparation extends JPanel implements ActionListener {
    static final int W = 960, H = 680;
    static final Color BG = new Color(0x260808), PACO = new Color(0x4b1912), SPICE = new Color(0x8c5e47),
            SAND = new Color(0xc8a588), MILL = new Color(0x593c33), CREAM = new Color(0xf4eadf);

    static final String[][] PHASES = {
        {"СТАРТ", "Работает первая ступень — самая мощная. Она поднимает ракету на 60–70 км."},
        {"ОТДЕЛЕНИЕ 1-Й СТУПЕНИ", "Пустые баки — лишний вес. Ступень отделяется и падает."},
        {"РАБОТАЕТ 2-Я СТУПЕНЬ", "Ракета стала легче и разгоняется почти до 7,9 км/с."},
        {"ОТДЕЛЕНИЕ 2-Й СТУПЕНИ", "Остаётся только последняя ступень с полезным грузом."},
        {"СБРОС ОБТЕКАТЕЛЯ", "Воздуха почти нет — защитный «колпак» больше не нужен."},
        {"СПУТНИК НА ОРБИТЕ!", "Спутник раскрывает солнечные батареи. Миссия выполнена!"},
    };

    int t = 0;
    final float[][] stars = new float[150][3];
    final Random rnd = new Random();
    final Timer timer = new Timer(30, this);

    public StageSeparation() {
        setPreferredSize(new Dimension(W, H));
        setBackground(BG);
        for (float[] s : stars) { s[0] = rnd.nextInt(W); s[1] = rnd.nextInt(H); s[2] = rnd.nextFloat(); }
        setFocusable(true);
        addKeyListener(new KeyAdapter() {
            public void keyPressed(KeyEvent e) { if (e.getKeyCode() == KeyEvent.VK_R) t = 0; }
        });
        timer.start();
    }

    int phase() { return t < 120 ? 0 : t < 170 ? 1 : t < 280 ? 2 : t < 330 ? 3 : t < 400 ? 4 : 5; }

    public void actionPerformed(ActionEvent e) {
        t++; if (t > 700) t = 0;
        for (float[] s : stars) { s[1] += 1 + s[2] * 3; if (s[1] > H) { s[1] = 0; s[0] = rnd.nextInt(W); } }
        repaint();
    }

    void flame(Graphics2D g, int x, int y, int w) {
        int len = 50 + rnd.nextInt(30);
        g.setColor(SAND);
        g.fillPolygon(new int[]{x - w, x + w, x}, new int[]{y, y, y + len}, 3);
        g.setColor(CREAM);
        g.fillPolygon(new int[]{x - w / 2, x + w / 2, x}, new int[]{y, y, y + len / 2}, 3);
    }

    // ступень: прямоугольник с подписью
    void stage(Graphics2D g, int x, int y, int w, int h, Color c, String label, boolean fins) {
        if (fins) {
            g.setColor(PACO);
            g.fillPolygon(new int[]{x - w / 2, x - w / 2 - 30, x - w / 2}, new int[]{y + h - 70, y + h, y + h}, 3);
            g.fillPolygon(new int[]{x + w / 2, x + w / 2 + 30, x + w / 2}, new int[]{y + h - 70, y + h, y + h}, 3);
        }
        g.setColor(c); g.fillRect(x - w / 2, y, w, h);
        g.setColor(MILL); g.fillRect(x - w / 2 + 10, y + h, w - 20, 14);
        g.setColor(c == CREAM || c == SAND ? PACO : CREAM);
        g.setFont(new Font("Arial", Font.BOLD, 30));
        g.drawString(label, x - 9, y + h / 2 + 10);
    }

    protected void paintComponent(Graphics g0) {
        super.paintComponent(g0);
        Graphics2D g = (Graphics2D) g0;
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        for (float[] s : stars) { g.setColor(s[2] > .8 ? SAND : CREAM); int r = 1 + (int) (s[2] * 2); g.fillOval((int) s[0], (int) s[1], r, r); }

        int cx = 480, p = phase();
        int topY = 120;              // верх полезного груза
        // ── 1-я ступень ──
        int s1y = topY + 330;
        if (p == 0) { flame(g, cx, s1y + 214, 40); stage(g, cx, s1y, 100, 200, SPICE, "1", true); }
        else {
            int k = Math.min(t - 120, 300);
            AffineTransform old = g.getTransform();
            g.rotate(Math.toRadians(k * 0.8), cx, s1y + 100 + k * 3);
            stage(g, cx, s1y + k * 3, 100, 200, SPICE, "1", true);
            g.setTransform(old);
        }
        // ── 2-я ступень ──
        int s2y = topY + 190;
        if (p <= 2) {
            if (p == 2) flame(g, cx, s2y + 154, 28);
            stage(g, cx, s2y, 100, 140, SAND, "2", false);
        } else {
            int k = Math.min(t - 280, 300);
            AffineTransform old = g.getTransform();
            g.rotate(Math.toRadians(-k * 0.7), cx, s2y + 70 + k * 3);
            stage(g, cx, s2y + k * 3, 100, 140, SAND, "2", false);
            g.setTransform(old);
        }
        // ── 3-я ступень ──
        if (p >= 3 && p <= 4) flame(g, cx, topY + 190, 18);
        g.setColor(CREAM); g.fillRect(cx - 50, topY + 100, 100, 90);
        g.setColor(PACO); g.setFont(new Font("Arial", Font.BOLD, 30)); g.drawString("3", cx - 9, topY + 155);

        // ── обтекатель и спутник ──
        int open = p < 4 ? 0 : Math.min((t - 330) * 2, 150);
        if (p >= 4) {
            g.setColor(MILL); g.fillRect(cx - 16, topY + 20, 32, 80);
            g.setColor(SAND); g.fillOval(cx - 22, topY + 10, 44, 44);
            int panel = p == 5 ? Math.min((t - 400) * 4, 170) : 0;
            g.setColor(SPICE);
            g.fillRect(cx - 22 - panel, topY + 50, panel, 34);
            g.fillRect(cx + 22, topY + 50, panel, 34);
            g.setColor(SAND);
            for (int i = 20; i < panel; i += 22) { g.drawLine(cx - 22 - i, topY + 50, cx - 22 - i, topY + 84); g.drawLine(cx + 22 + i, topY + 50, cx + 22 + i, topY + 84); }
        }
        // половинки обтекателя
        Path2D left = new Path2D.Double();
        left.moveTo(cx, topY - 60); left.quadTo(cx - 50, topY - 10, cx - 50, topY + 40); left.lineTo(cx - 50, topY + 100); left.lineTo(cx, topY + 100); left.closePath();
        Path2D right = new Path2D.Double();
        right.moveTo(cx, topY - 60); right.quadTo(cx + 50, topY - 10, cx + 50, topY + 40); right.lineTo(cx + 50, topY + 100); right.lineTo(cx, topY + 100); right.closePath();
        AffineTransform old = g.getTransform();
        g.translate(-open, open * 0.6); g.rotate(Math.toRadians(-open * 0.3), cx, topY + 100);
        g.setColor(SPICE); g.fill(left);
        g.setTransform(old);
        g.translate(open, open * 0.6); g.rotate(Math.toRadians(open * 0.3), cx, topY + 100);
        g.setColor(SPICE); g.fill(right);
        g.setTransform(old);

        // ── подписи ──
        g.setColor(SAND); g.setFont(new Font("Arial", Font.BOLD, 26));
        g.drawString("РАЗДЕЛЕНИЕ СТУПЕНЕЙ", 30, 50);
        g.setFont(new Font("Arial", Font.PLAIN, 15)); g.setColor(SPICE);
        g.drawString("Java · программа 3 из 16 · R — заново", 30, 75);
        // шкала этапов
        for (int i = 0; i < PHASES.length; i++) {
            g.setColor(i <= p ? SAND : MILL);
            g.fillOval(700, 140 + i * 60, 22, 22);
            g.setFont(new Font("Arial", i == p ? Font.BOLD : Font.PLAIN, 15));
            g.setColor(i == p ? CREAM : SPICE);
            g.drawString(PHASES[i][0], 732, 157 + i * 60);
        }
        g.setColor(PACO); g.fillRect(0, H - 80, W, 80);
        g.setColor(SAND); g.setFont(new Font("Arial", Font.BOLD, 22));
        g.drawString(PHASES[p][0], 30, H - 46);
        g.setColor(CREAM); g.setFont(new Font("Arial", Font.PLAIN, 17));
        g.drawString(PHASES[p][1], 30, H - 18);
    }

    public static void main(String[] args) {
        SwingUtilities.invokeLater(() -> {
            JFrame f = new JFrame("Программа 3 · Java · Разделение ступеней");
            f.setDefaultCloseOperation(JFrame.EXIT_ON_CLOSE);
            f.add(new StageSeparation());
            f.pack(); f.setResizable(false); f.setLocationRelativeTo(null); f.setVisible(true);
        });
    }
}
