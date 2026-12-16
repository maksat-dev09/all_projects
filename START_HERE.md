# 🚀 START HERE - Portfolio Platform Quick Start

## ✅ Current Status

The portfolio is **fully operational** with **13 students** and **13 projects**.

### Server: http://localhost:8001 ✅ (Already Running)

---

## 📱 How to Access the Portfolio

### Option 1: Automatic Opening
The server opens your browser automatically. If it didn't:
1. Open your browser
2. Go to: **http://localhost:8001**

### Option 2: Command Line
```bash
cd "c:\Users\user\Desktop\все проекты"
node serve.js
```

---

## 🎯 What You Can Do

### Click on Any Student Card

#### ✅ Working Projects (6 students)
These open **immediately** when you click:
1. **Алиханов Жылдызбек** → Opens Netlify deployed project (new tab)
2. **Калысбекова Перизат** → Opens Vercel deployed project (new tab) ⭐ **NEW!**
3. **Базарбаева Азиза** → Opens local HTML project
4. **Ибрагимов Эмир** → Opens local HTML project
5. **Сагынбаев Нурислам** → Opens local HTML project
6. **Толомушов Нураалы** → Opens local HTML project

#### ⚙️ Backend Projects (6 students)
These show **setup instructions** when you click:
- Артур Маширов (Flask)
- Жаркынбаева Айдана (Vite + React)
- Каримов.Мухаммадазиз (Flask)
- Курмантаев Самат (Django)
- Муниров Нурел (Flask)
- Турусбекова Наргиза (Streamlit)

**To view backend projects:**
1. Click on the student
2. Read the dialog with setup instructions
3. Open terminal and run the command shown
4. Access project at the URL provided

---

## 🔄 To Restart the Server

If server crashes or you need to restart:

```bash
cd "c:\Users\user\Desktop\все проекты"
node serve.js
```

---

## ➕ To Add New Student Projects

1. Create a folder with student name: `c:\Users\user\Desktop\все проекты\Student Name\`
2. Add project files to that folder
3. Run: `node build.js`
4. Server automatically picks up new projects (refresh browser)

---

## 🌐 To Add Deployed Student URLs

If a student has a project deployed online:

1. Open `build.js` with text editor
2. Find the section: `// Check if this student has a deployed URL`
3. Add their URL:
   ```javascript
   } else if (studentName === 'Student Name') {
       externalUrl = 'https://student-deployed-url.com';
   }
   ```
4. Run: `node build.js`
5. Refresh browser

---

## 📊 Current Portfolio Overview

| Statistic | Count |
|-----------|-------|
| Total Students | 13 |
| Total Projects | 13 |
| Working Now | 6 ✅ |
| Need Backend | 6 ⚙️ |
| External URLs | 2 🌍 |

---

## 🛠️ Common Tasks

### View Portfolio
```bash
# Server is already running
# Just open: http://localhost:8001
```

### Scan for New Projects
```bash
node build.js
```

### Rebuild Everything
```bash
node build.js
# Then refresh browser
```

### Stop Server
```bash
# Press Ctrl+C in the terminal where server is running
```

### Start Server Again
```bash
cd "c:\Users\user\Desktop\все проекты"
node serve.js
```

---

## 📁 Important Files

| File | Purpose |
|------|---------|
| `index.html` | Portfolio interface |
| `data.js` | Student & project data |
| `serve.js` | Server (runs on 8001) |
| `build.js` | Scans student folders |
| `PORTFOLIO_SUMMARY.txt` | Full status overview |
| `LATEST_UPDATE.md` | What changed recently |

---

## 🎓 New in This Session

✅ **Added Калысбекова Перизат's Vercel Project**
- URL: https://chubaka-iota.vercel.app
- Opens when you click her name

✅ **Fixed Project URLs**
- Каримов now points to home page (was 404)
- Турдакунов fixed URL encoding

✅ **Better Backend Detection**
- Backend projects show "⚙️ Backend" badge
- Clear setup instructions in dialog

---

## 🚨 If Something Goes Wrong

| Issue | Solution |
|-------|----------|
| Browser shows 404 | Refresh page (F5 or Ctrl+R) |
| New students not showing | Run: `node build.js` then refresh |
| Server won't start | Check port 8001 is free, or try port 8000 |
| Can't see data.js | Run: `node build.js` |
| Cyrillic names broken | Ensure files are UTF-8 encoded |

---

## 💡 Tips

- **Search** students at top of portfolio (search box)
- **Responsive** - works on phone/tablet too
- **Fast** - loads in under 1 second
- **No Database** - works with just files and folders
- **Multiple URLs** - can add external deployed projects

---

## 📞 Need Help?

1. Check **PORTFOLIO_GUIDE.md** for full documentation
2. Check **PORTFOLIO_SUMMARY.txt** for complete status
3. Check **STATUS.md** for detailed student info
4. Check terminal output for server messages

---

## ✨ You're All Set!

The portfolio is ready to go. Just:
1. Open **http://localhost:8001**
2. Click on any student
3. Enjoy their projects!

**Server Status:** ✅ Running on http://localhost:8001
