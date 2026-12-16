"""Благотворительный сайт «Тёплые руки» (Flask + SQLite).
Страницы: / /projects /donate /volunteer /about /admin
Запуск: python app.py  ->  http://127.0.0.1:5000
Админка: http://127.0.0.1:5000/admin  (пароль в ADMIN_PASSWORD)
"""
import csv
import io
import os
import re
import sqlite3
from datetime import datetime
from pathlib import Path

from flask import (Flask, Response, jsonify, redirect, render_template,
                   request, session, url_for)

BASE = Path(__file__).parent
DB = BASE / "charity.db"

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "change-me-please")
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "admin123")  # смените!

ROLES = ["Привезти помощь семьям", "Фасовать и собирать наборы",
         "Вести соцсети и фото", "Другое"]
PHONE_RE = re.compile(r"^\+?[\d\s()-]{9,16}$")

# id, значок, название, цель, собрано, описание, цена единицы, формы слова
SEED = [
    ("winter", "🧣", "Тёплая зима", 600000, 412000,
     "Тёплая одежда, одеяла и уголь для семей, у которых нет денег на отопление.",
     800, "комплект тёплой одежды|комплекта тёплой одежды|комплектов тёплой одежды"),
    ("school", "🎒", "Школьный рюкзак", 360000, 198000,
     "Рюкзак, тетради и форма для детей из многодетных семей к началу учебного года.",
     1200, "школьный набор|школьных набора|школьных наборов"),
    ("shelter", "🐕", "Приют для животных", 240000, 87000,
     "Корм, лечение и стерилизация для бездомных собак и кошек Бишкека.",
     600, "мешок корма|мешка корма|мешков корма"),
]


def db():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    return con


def init_db():
    with db() as con:
        con.executescript("""
        CREATE TABLE IF NOT EXISTS projects(
            id TEXT PRIMARY KEY, icon TEXT, name TEXT, goal INTEGER, raised INTEGER,
            text TEXT, price INTEGER, unit TEXT);
        CREATE TABLE IF NOT EXISTS donations(
            id INTEGER PRIMARY KEY AUTOINCREMENT, project TEXT, amount INTEGER,
            donor TEXT, monthly INTEGER, created TEXT);
        CREATE TABLE IF NOT EXISTS volunteers(
            id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, phone TEXT,
            role TEXT, created TEXT);""")
        if not con.execute("SELECT 1 FROM projects").fetchone():
            con.executemany("INSERT INTO projects VALUES(?,?,?,?,?,?,?,?)", SEED)


def projects():
    out = []
    for r in db().execute("SELECT * FROM projects ORDER BY rowid"):
        d = dict(r)
        d["unit"] = d["unit"].split("|")
        out.append(d)
    return out


def now():
    return datetime.now().isoformat(timespec="seconds")


@app.route("/")
def index():
    return render_template("index.html", projects=projects())


@app.route("/projects")
def projects_page():
    return render_template("projects.html", projects=projects())


@app.route("/donate")
def donate_page():
    return render_template("donate.html", projects=projects())


@app.route("/volunteer")
def volunteer_page():
    return render_template("volunteer.html", projects=projects(), roles=ROLES)


@app.route("/about")
def about():
    return render_template("about.html", projects=projects())


@app.post("/api/donate")
def donate():
    data = request.get_json(silent=True) or {}
    try:
        amount = int(data.get("amount", 0))
    except (TypeError, ValueError):
        amount = 0
    if not 50 <= amount <= 10_000_000:
        return jsonify(error="Сумма должна быть от 50 до 10 000 000 сом."), 400
    donor = str(data.get("name", "")).strip()[:60]
    with db() as con:
        if not con.execute("SELECT 1 FROM projects WHERE id=?", (data.get("project"),)).fetchone():
            return jsonify(error="Проект не найден."), 400
        con.execute("INSERT INTO donations(project,amount,donor,monthly,created) VALUES(?,?,?,?,?)",
                    (data["project"], amount, donor, 1 if data.get("monthly") else 0, now()))
        con.execute("UPDATE projects SET raised=raised+? WHERE id=?", (amount, data["project"]))
    return jsonify(ok=True, projects=projects())


@app.post("/api/volunteer")
def volunteer():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()[:80]
    phone = str(data.get("phone", "")).strip()
    role = data.get("role")
    if not name:
        return jsonify(error="Введите имя."), 400
    if not PHONE_RE.match(phone):
        return jsonify(error="Введите телефон, например +996 700 123 456."), 400
    if role not in ROLES:
        return jsonify(error="Выберите, чем хотите помочь."), 400
    with db() as con:
        con.execute("INSERT INTO volunteers(name,phone,role,created) VALUES(?,?,?,?)",
                    (name, phone, role, now()))
    return jsonify(ok=True)


# ---------- админка ----------
@app.route("/admin", methods=["GET", "POST"])
def admin():
    error = None
    if request.method == "POST":
        if request.form.get("password") == ADMIN_PASSWORD:
            session["admin"] = True
            return redirect(url_for("admin"))
        error = "Неверный пароль."
    if not session.get("admin"):
        return render_template("admin.html", login=True, error=error)
    con = db()
    return render_template(
        "admin.html", login=False, projects=projects(),
        donations=con.execute("SELECT * FROM donations ORDER BY id DESC LIMIT 200").fetchall(),
        volunteers=con.execute("SELECT * FROM volunteers ORDER BY id DESC").fetchall(),
        total=con.execute("SELECT COALESCE(SUM(amount),0) FROM donations").fetchone()[0])


@app.route("/admin/donations.csv")
def export():
    if not session.get("admin"):
        return redirect(url_for("admin"))
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["id", "проект", "сумма", "имя", "ежемесячно", "дата"])
    for r in db().execute("SELECT * FROM donations ORDER BY id"):
        w.writerow(list(r))
    return Response("\ufeff" + buf.getvalue(), mimetype="text/csv",
                    headers={"Content-Disposition": "attachment; filename=donations.csv"})


@app.route("/admin/logout")
def logout():
    session.clear()
    return redirect(url_for("index"))


init_db()

if __name__ == "__main__":
    app.run( host='127.0.0.1', port=8000)
