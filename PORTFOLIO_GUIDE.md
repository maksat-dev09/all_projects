# Student Portfolio Platform - Complete Guide

## Overview

This is a professional web-based student portfolio platform that automatically scans student folders and displays their projects. The platform supports both local static projects and links to externally deployed applications.

**🎯 Current Status:** 12 students, 5 fully working projects ✅

---

## 🚀 Getting Started

### Start the Server

```bash
cd "c:\Users\user\Desktop\все проекты"
node serve.js
```

The server will:
- Start on `http://localhost:8001` (or next available port)
- Automatically open in your browser
- Display all 12 students and their projects

### Scan for New Projects

```bash
node build.js
```

This will:
- Scan all student folders
- Detect project types (Web, Flask, Django, Vite, etc.)
- Generate/update `data.js` with project data
- Output statistics

---

## 📚 Project Categories

### ✅ Working Projects (5/12)

These projects can be opened directly by clicking on the student name:

| Student | Type | Entry Point | Status |
|---------|------|-------------|--------|
| **Алиханов Жылдызбек** | External URL | https://cheery-froyo-d8e957.netlify.app | Opens in new tab |
| **Базарбаева Азиза** | HTML | 02_JavaScript/02_javascript_orbit.html | Local server |
| **Ибрагимов Эмир** | HTML | index.html | Local server |
| **Сагынбаев Нурислам** | HTML | index.html | Local server |
| **Толомушов Нураалы** | HTML | Кубат — кубаттоочу робот.html | Local server |

### ⚙️ Backend Required (6/12)

These projects show setup instructions when clicked:

| Student | Type | Backend | Setup Command |
|---------|------|---------|---------------|
| **Артур Маширов** | Flask | Flask | `python app.py` |
| **Жаркынбаева Айдана** | Vite + React | Node.js | `npm run dev` |
| **Каримов.Мухаммадазиз** | Flask | Flask | `python app.py` |
| **Курмантаев Самат** | Django | Django | `python manage.py runserver` |
| **Муниров Нурел** | Flask | Flask | `python app.py` |
| **Турусбекова Наргиза** | Streamlit | Python | `streamlit run app.py` |

**Why they don't work locally:**
- Flask/Django projects have server-side template rendering
- Vite projects need build compilation
- Streamlit requires specific runtime
- Raw template files can't be served without backend

---

## 🔧 Architecture

### File Structure

```
все проекты/
├── serve.js              # HTTP server (Node.js)
├── build.js              # Project scanner & builder
├── index.html            # Portfolio UI
├── data.js               # Auto-generated project data
├── serve.py              # Python server alternative
├── build.py              # Python builder alternative
├── STATUS.md             # Current status report
├── CHANGELOG.md          # Recent changes
├── PORTFOLIO_GUIDE.md    # This file
└── [Student Folders]/
    ├── Алиханов Жылдызбек/
    ├── Артур Маширов/
    └── ...
```

### How It Works

1. **Scan Phase** (`build.js`):
   - Reads all student directories
   - Finds HTML files, Python apps, Flask/Django projects
   - Generates `data.js` with project metadata

2. **Serve Phase** (`serve.js`):
   - Starts HTTP server
   - Serves static HTML files
   - Handles Cyrillic/UTF-8 URLs
   - Returns 404 for non-existent files

3. **Display Phase** (`index.html`):
   - Loads portfolio data from `data.js`
   - Renders student grid
   - Handles project opening logic

---

## 📋 Features

### For Static Projects
- **Direct Open:** Click student → Opens project immediately
- **Local Serving:** Files served from Node.js HTTP server
- **Full HTML Support:** Any HTML file with assets (CSS, JS, images)

### For Backend Projects
- **Smart Detection:** Automatically identifies projects needing servers
- **Visual Badges:** "⚙️ Backend" indicator on cards
- **Helper Dialog:** Shows setup instructions when clicked
- **Clear Guidance:** Tells user what backend is needed and how to run it

### Technical Features
- ✅ Cyrillic filename support (UTF-8 encoding)
- ✅ Automatic MIME type detection
- ✅ CORS headers enabled
- ✅ Proper error pages (404)
- ✅ Port auto-detection (8000-8010)
- ✅ No external dependencies required

---

## 🛠️ Customization

### Adding New Students

1. Create a folder with student's name in root directory
2. Add project files to the folder
3. Run `node build.js` to scan
4. Server automatically finds and indexes the project

### Adding External URLs

Edit `build.js` and add to the student folder scanning section:

```javascript
// Check if this student has a deployed URL
let externalUrl = null;
if (studentName === 'Your Student Name') {
    externalUrl = 'https://deployed-url.com';
}
```

Then rebuild:
```bash
node build.js
```

### Supported Project Types

The scanner automatically detects:
- **Web:** HTML, HTM files
- **Python:** .py files
- **Code:** JS, TS, JSX, TSX, CSS, etc.
- **Documents:** PDF, DOCX, XLSX, PPTX
- **Media:** Images, videos, audio
- **Archives:** ZIP, RAR, 7Z
- **Text:** TXT, MD, RTF

---

## 🐍 Python Alternative

This platform includes Python equivalents of the Node.js scripts:

```bash
# Python server
python serve.py

# Python builder
python build.py
```

Both produce the same results as their Node.js counterparts.

---

## 🔐 Security Notes

- ✅ No code execution from student folders
- ✅ Path traversal protection (can't access parent directories)
- ✅ No database or backend logic exposed
- ✅ Static file serving only (by default)
- ✅ Safe for local/intranet use

---

## 🐛 Troubleshooting

### "Port already in use"
Server automatically tries next port (8000, 8001, 8002, etc.)
Check: `netstat -ano | findstr :8000-8010`

### "data.js not found"
Run the builder first: `node build.js`

### "404 Not Found" for valid project
- Verify file paths in `data.js`
- Run `node build.js` again
- Check file actually exists

### Cyrillic filenames not working
- Ensure files are UTF-8 encoded
- Server handles URL encoding automatically
- Test with: `http://localhost:8001/encoded-filename.html`

### Flask project shows error when clicked
1. This is expected behavior
2. User needs to run Flask backend separately
3. Click shows setup instructions
4. Backend provides own URL to access project

---

## 📊 Data Structure

### Project Object

```javascript
{
  "id": "unique-id",
  "name": "Student Name",
  "type": "web|python|flask|django|etc",
  "extension": ".html|.py|etc",
  "size": 12345,
  "formatted_size": "12.3 KB",
  "url": "path/to/file.html or external-url",
  "external": true|false,
  "files": null|[...],
  "entry_point": "path/to/main/file"
}
```

### Statistics

```javascript
{
  "total_students": 12,
  "total_projects": 12,
  "type_counts": {
    "web": 11,
    "python": 1
  }
}
```

---

## 🎓 Use Cases

### School/Classroom
- Display student work to other students and parents
- Share via local network URL
- No external dependencies needed

### Portfolio Review
- Quick overview of all student projects
- Click to view each project
- Identify project types at a glance

### Project Management
- Central hub for all student work
- Track what projects are deployed vs local
- Easy to add new students/projects

---

## ⚡ Performance

- **Initial Load:** <1 second
- **Project Open:** Instant for static HTML
- **Search Filtering:** Real-time as you type
- **Memory Usage:** Minimal (no server-side processing)

---

## 🔄 Version History

### Current Version
- 12 students scanned
- 5 projects fully working
- 6 projects show setup instructions
- Backend detection implemented
- Cyrillic support working

### Recent Fixes
1. Fixed Каримов project to use home.html instead of 404.html
2. Fixed Турдакунов URL encoding for root-level files
3. Added backend project detection and guidance
4. Improved UI with status badges

---

## 📞 Support

For issues or questions:

1. Check `STATUS.md` for current project status
2. Review `CHANGELOG.md` for recent changes
3. Check server logs in terminal when running `node serve.js`
4. Verify file paths and permissions
5. Ensure Node.js is installed and working

---

## 📄 License

This portfolio platform is provided as-is for educational use.

---

## 🎉 Summary

A simple yet powerful portfolio platform that:
- ✅ Requires NO database
- ✅ Requires NO backend framework
- ✅ Requires NO npm packages
- ✅ Works with vanilla HTML
- ✅ Handles Cyrillic perfectly
- ✅ Scales to many students
- ✅ Easy to deploy locally or remotely

Perfect for schools, classes, and educational institutions! 🎓
