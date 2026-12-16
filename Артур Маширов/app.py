from flask import Flask, render_template, jsonify
import json
from pathlib import Path

app = Flask(__name__)
DATA = json.loads(Path(__file__).with_name("apps.json").read_text(encoding="utf-8"))

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/apps")
def get_apps():
    return jsonify(DATA)

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
