╔════════════════════════════════════════════════════════════════════════════════╗
║                    STUDENT PORTFOLIO PLATFORM v1.0                             ║
║           Professional Platform for Displaying Student Projects                ║
╚════════════════════════════════════════════════════════════════════════════════╝


📋 QUICK START
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Before launching the platform, you need to generate the project database.

STEP 1: Generate Project Database
  Open terminal in this directory and run:
  
    python build.py
  
  This script will:
    ✓ Scan all student folders
    ✓ Detect all projects automatically
    ✓ Generate data.js file
    ✓ Show detailed statistics


STEP 2: Start Local Server
  After build.py completes, run:
  
    python serve.py
  
  The server will:
    ✓ Start on localhost:8000 (or next available port)
    ✓ Automatically open your browser
    ✓ Display the portfolio platform


📂 FILES & DIRECTORIES
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Main Platform Files:
  • index.html       - Main portfolio page (HTML + CSS + JavaScript)
  • build.py         - Scans projects and creates data.js
  • serve.py         - Local development server
  • data.js          - Generated automatically, contains all project data
  • README.txt       - This file

Student Directories:
  Every folder in this directory represents a student
  Example structure:
  
    Алиханов Жылдызбек/
    ├── Project 1 (folder or file)
    ├── Project 2
    └── ...
    
    Артур Маширов/
    ├── Web Project (with index.html)
    ├── Python Project
    └── ...


🔧 HOW IT WORKS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

PROJECT DETECTION:
  
  Folder First Level → Student
    └─ Subfolders/Files → Student's Projects
  
  File First Level (.html) → Student with 1 Project
  
  Special Cases:
    • Single subfolder in student folder → Treated as ZIP wrapper
    • Projects with index.html → Detected as Web projects
    • Python files → Detected as Python projects
    • PDF, images, videos → Detected automatically


SUPPORTED PROJECT TYPES:
  
  🌐 Web         - HTML, CSS, JavaScript websites
  🐍 Python      - Python scripts and applications
  📄 Word        - .doc, .docx documents
  📊 Excel       - .xls, .xlsx, .csv files
  🎯 PowerPoint  - .ppt, .pptx presentations
  📕 PDF         - PDF documents
  🖼️  Images     - PNG, JPG, GIF, SVG, etc.
  🎬 Video       - MP4, WebM, MOV files
  🎵 Audio       - MP3, WAV, FLAC files
  📦 Archive     - ZIP, RAR, 7Z files
  📝 Text        - TXT, MD files
  💻 Code        - JS, TS, Java, C++, Rust, Go, etc.
  📂 Folder      - Directories with multiple files


✨ FEATURES
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

✓ Automatic Project Discovery
  - Scans all student folders recursively
  - Detects 14+ file types
  - Handles Cyrillic filenames
  - Works with special characters in names

✓ Beautiful Modern Design
  - Glass morphism effects
  - Smooth animations
  - Dark professional theme
  - Responsive on all devices

✓ Smart Navigation
  - Student cards with project counts
  - Full-text search by student name
  - Hash-based navigation (#student-name)
  - Browser back button support

✓ Project Management
  - Multiple view modes (web, pdf, image, video, etc.)
  - File browser for folders
  - Project filters by type
  - Load more functionality for large collections

✓ Media Viewers
  - Embedded PDF viewer
  - Image gallery
  - Video player with controls
  - Audio player
  - File downloads

✓ Performance
  - Local-only operation (no internet required)
  - Fast loading
  - Optimized for large projects


⚙️ REQUIREMENTS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

✓ Python 3.6 or higher
✓ Modern web browser (Chrome, Firefox, Safari, Edge)
✓ No external dependencies required!


🚀 USAGE EXAMPLES
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Example 1: First Time Setup
  
  $ cd "c:\Users\user\Desktop\все проекты"
  $ python build.py          # Creates data.js
  $ python serve.py          # Opens browser


Example 2: Rebuild After Adding Projects
  
  After adding new student folders or projects:
  
  $ python build.py          # Rescan and rebuild data.js
  $ python serve.py          # Continue serving


Example 3: Access Platform

  Web Browser: http://localhost:8000
  
  Search: Use the search bar to find students
  Open Student: Click on student card
  Filter Projects: Use type filters
  Open Project: Click project card
  View File: See embedded viewers for media


📊 BUILD OUTPUT EXAMPLE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

🔍 Сканирование проектов учеников...
📂 Корневая папка: c:\Users\user\Desktop\все проекты

✅ Алиханов Жылдызбек: 1 проект
✅ Артур Маширов: 2 проекта
✅ Базарбаева Азиза: 16 проектов
✅ Жаркынбаева Айдана: 1 проект
✅ Ибрагимов Эмир: 1 проект
✅ Калысбекова Перизат: 1 проект
✅ Курмантаев Самат: 1 проект
✅ Муниров Нурел: 1 проект
✅ Сагынбаев Нурислам: 1 проект
✅ Толомушов Нураалы: 1 проект
✅ Турусбекова Наргиза: 1 проект

==================================================
📊 СТАТИСТИКА
==================================================
👥 Всего учеников: 11
📁 Всего проектов: 28

📈 По типам проектов:
  🌐 Web: 10
  🐍 Python: 4
  📝 Text: 3
  💻 Code: 11
  ...

✅ data.js успешно создан!


⚠️ IMPORTANT NOTES
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

✓ DO NOT modify student folders or projects
✓ DO NOT edit generated data.js (it's auto-generated)
✓ DO NOT move or rename build.py and serve.py
✓ Always run build.py before serve.py
✓ Run build.py again after adding new projects


🔄 WORKFLOW
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. Add new student folders in this directory
2. Run: python build.py
3. Run: python serve.py
4. Platform automatically updates


🐛 TROUBLESHOOTING
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Problem: "data.js not found"
Solution: Run python build.py first

Problem: Port 8000 is already in use
Solution: serve.py will automatically try ports 8001-8010

Problem: Browser doesn't open automatically
Solution: Open http://localhost:8000 manually

Problem: Projects don't appear in search
Solution: 
  1. Check if folder names are correct
  2. Run: python build.py again
  3. Refresh browser (F5)

Problem: Chinese/Cyrillic characters showing incorrectly
Solution: 
  1. Ensure files are saved as UTF-8
  2. Run: python build.py again
  3. Clear browser cache


📞 SUPPORT
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

For issues:
1. Check this README
2. Verify Python version: python --version
3. Check terminal output for error messages
4. Ensure all files are in the same directory


📄 VERSION
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Student Portfolio Platform v1.0
Created: December 2024
Updated: December 2024
Language: Python 3, HTML5, CSS3, Vanilla JavaScript


╔════════════════════════════════════════════════════════════════════════════════╗
║                     Ready to showcase amazing student work!                   ║
╚════════════════════════════════════════════════════════════════════════════════╝
