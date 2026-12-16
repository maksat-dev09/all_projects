#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Portfolio Platform Builder
Автоматически сканирует проекты учеников и создаёт data.js
"""

import os
import json
import sys
import re
import io
from pathlib import Path
from urllib.parse import quote
from collections import defaultdict

# Ensure UTF-8 encoding
if sys.stdout.encoding != 'utf-8':
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8')

# Служебные папки и файлы для игнорирования
IGNORE_DIRS = {
    '__MACOSX', 'DS_Store', 'Thumbs.db', '.git', 'node_modules', 
    '__pycache__', '.venv', 'venv', '.idea', '.vscode', '.kiro',
    '.pytest_cache', 'build', 'dist', 'egg-info', '.mypy_cache',
    'alembic', 'logs', 'charity_flask'  # Дополнительные служебные папки
}

IGNORE_FILES = {
    'Thumbs.db', '.gitignore', '.env', '.DS_Store', 'README.md',
    'requirements.txt', 'package.json', 'package-lock.json',
    'pytest.ini', 'alembic.ini', '.gitattributes'
}

IGNORE_EXTENSIONS = {
    '.pyc', '.pyo', '.pyd', '.egg-info', '.dist-info'
}

# Расширения файлов для определения типа проекта
FILE_TYPES = {
    'web': {'.html', '.htm'},
    'python': {'.py'},
    'word': {'.doc', '.docx'},
    'excel': {'.xls', '.xlsx', '.csv'},
    'powerpoint': {'.ppt', '.pptx'},
    'pdf': {'.pdf'},
    'image': {'.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp', '.ico'},
    'video': {'.mp4', '.webm', '.mov', '.avi', '.mkv'},
    'audio': {'.mp3', '.wav', '.flac', '.aac', '.ogg'},
    'archive': {'.zip', '.rar', '.7z', '.tar', '.gz'},
    'text': {'.txt', '.md', '.rtf', '.log'},
    'code': {'.js', '.ts', '.tsx', '.jsx', '.css', '.scss', '.less', '.java', '.cpp', '.c', 
             '.cs', '.go', '.rs', '.rb', '.php', '.sh', '.pl', '.lua', '.kt', '.pas'}
}

def should_ignore(name, is_dir=False):
    """Проверяет, нужно ли игнорировать файл или папку"""
    if name.startswith('.'):
        return True
    if name in IGNORE_FILES:
        return True
    if is_dir and name in IGNORE_DIRS:
        return True
    if name.endswith('.tmp'):
        return True
    if '._' in name:  # Mac OS метаданные
        return True
    return False

def get_file_type(filepath):
    """Определяет тип файла по расширению"""
    ext = Path(filepath).suffix.lower()
    for file_type, exts in FILE_TYPES.items():
        if ext in exts:
            return file_type
    return 'other'

def get_file_size(filepath):
    """Возвращает размер файла в байтах"""
    try:
        return os.path.getsize(filepath)
    except (OSError, FileNotFoundError):
        return 0

def format_file_size(size):
    """Форматирует размер файла в читаемый вид"""
    for unit in ['B', 'KB', 'MB', 'GB']:
        if size < 1024:
            if unit == 'B':
                return f"{size} {unit}"
            return f"{size:.1f} {unit}"
        size /= 1024
    return f"{size:.1f} TB"

def natural_sort_key(text):
    """Естественная сортировка с поддержкой кириллицы и чисел"""
    text_lower = str(text).lower()
    
    # Разбиваем текст на части: текст и числа
    parts = []
    current = ''
    for char in text_lower:
        if char.isdigit():
            if current and not current[-1].isdigit():
                if current:
                    parts.append(('text', current))
                current = char
            else:
                current += char
        else:
            if current and current[-1].isdigit():
                if current:
                    parts.append(('num', int(current)))
                current = char
            else:
                current += char
    
    if current:
        if current[0].isdigit():
            parts.append(('num', int(current)))
        else:
            parts.append(('text', current))
    
    return parts

def find_index_html(folder_path, max_depth=3):
    """Ищет index.html на глубине до 3 уровней"""
    for root, dirs, files in os.walk(folder_path):
        # Проверяем глубину
        depth = root[len(folder_path):].count(os.sep)
        if depth > max_depth:
            dirs[:] = []
            continue
        
        # Удаляем служебные папки
        dirs[:] = [d for d in dirs if not should_ignore(d, is_dir=True)]
        
        if 'index.html' in files:
            return os.path.relpath(os.path.join(root, 'index.html'), folder_path)
    
    # Если index.html не найден, ищем первый HTML-файл
    html_files = []
    for root, dirs, files in os.walk(folder_path):
        depth = root[len(folder_path):].count(os.sep)
        if depth > max_depth:
            dirs[:] = []
            continue
        
        dirs[:] = [d for d in dirs if not should_ignore(d, is_dir=True)]
        
        for f in files:
            if f.lower().endswith(('.html', '.htm')):
                html_files.append(os.path.join(root, f))
    
    if html_files:
        html_files.sort()
        return os.path.relpath(html_files[0], folder_path)
    
    return None

def scan_folder(folder_path, relative_to_root):
    """Сканирует папку проекта и возвращает информацию о файлах"""
    files = []
    total_size = 0
    
    try:
        for item in os.listdir(folder_path):
            if should_ignore(item, is_dir=False) and not os.path.isdir(os.path.join(folder_path, item)):
                continue
            
            item_path = os.path.join(folder_path, item)
            
            if os.path.isdir(item_path):
                if should_ignore(item, is_dir=True):
                    continue
                # Для папок, добавляем информацию
                size = get_folder_size(item_path)
                total_size += size
                files.append({
                    'name': item,
                    'type': 'folder',
                    'size': size,
                    'formatted_size': format_file_size(size)
                })
            else:
                size = get_file_size(item_path)
                total_size += size
                file_type = get_file_type(item)
                ext = Path(item).suffix.lower()
                
                files.append({
                    'name': item,
                    'type': file_type,
                    'extension': ext if ext else 'no_ext',
                    'size': size,
                    'formatted_size': format_file_size(size)
                })
    except (OSError, PermissionError):
        pass
    
    # Сортируем файлы по имени (естественная сортировка)
    files.sort(key=lambda x: natural_sort_key(x['name']))
    
    # Ограничиваем список 200 элементами для отображения
    return files[:200], total_size

def get_folder_size(folder_path):
    """Рекурсивно считает размер папки"""
    total = 0
    try:
        for dirpath, dirnames, filenames in os.walk(folder_path):
            # Исключаем служебные папки
            dirnames[:] = [d for d in dirnames if not should_ignore(d, is_dir=True)]
            
            for f in filenames:
                if should_ignore(f):
                    continue
                filepath = os.path.join(dirpath, f)
                try:
                    total += os.path.getsize(filepath)
                except (OSError, FileNotFoundError):
                    pass
    except (OSError, PermissionError):
        pass
    return total

def scan_student_folder(student_path, student_name):
    """Сканирует папку ученика и возвращает его проекты"""
    projects = []
    
    try:
        items = os.listdir(student_path)
    except (OSError, PermissionError):
        return projects
    
    items = [item for item in items if not should_ignore(item, is_dir=False or os.path.isdir(os.path.join(student_path, item)))]
    
    # Проверяем, является ли это ZIP-обёрткой (только одна папка внутри)
    dirs = [item for item in items if os.path.isdir(os.path.join(student_path, item)) and not should_ignore(item, is_dir=True)]
    files = [item for item in items if os.path.isfile(os.path.join(student_path, item)) and not should_ignore(item)]
    
    # Если только одна папка и никаких файлов, считаем её ZIP-обёрткой
    if len(dirs) == 1 and len(files) == 0:
        wrapper_path = os.path.join(student_path, dirs[0])
        try:
            wrapper_items = os.listdir(wrapper_path)
        except (OSError, PermissionError):
            wrapper_items = []
        
        if wrapper_items:
            # Используем содержимое обёртки как проекты
            student_path = wrapper_path
            try:
                items = os.listdir(student_path)
            except (OSError, PermissionError):
                return projects
            items = [item for item in items if not should_ignore(item)]
    
    # Теперь сканируем элементы студента
    for idx, item in enumerate(items):
        item_path = os.path.join(student_path, item)
        
        if should_ignore(item):
            continue
        
        project_id = f"{student_name.lower().replace(' ', '-')}-{idx}"
        
        if os.path.isdir(item_path):
            # Это папка проекта
            # Определяем тип: проверяем, есть ли HTML
            html_file = find_index_html(item_path)
            
            if html_file:
                project_type = 'web'
                url = f"projects/{quote(student_name, safe='')}/{quote(item, safe='')}/{quote(html_file, safe='/')}"
                extension = '.html'
            else:
                project_type = 'folder'
                extension = 'folder'
                url = None
            
            size = get_folder_size(item_path)
            folder_files, _ = scan_folder(item_path, student_path)
            
            project = {
                'id': project_id,
                'name': item,
                'type': project_type,
                'extension': extension,
                'size': size,
                'formatted_size': format_file_size(size),
                'url': url,
                'files': folder_files if project_type == 'folder' else None,
                'entry_point': html_file if project_type == 'web' else None
            }
            projects.append(project)
        
        else:
            # Это отдельный файл
            file_type = get_file_type(item)
            size = get_file_size(item_path)
            ext = Path(item).suffix.lower()
            
            if file_type == 'web':
                url = f"projects/{quote(student_name, safe='')}/{quote(item, safe='/')}"
            elif file_type in ('pdf', 'image', 'video', 'audio'):
                url = f"projects/{quote(student_name, safe='')}/{quote(item, safe='/')}"
            else:
                url = None
            
            project = {
                'id': project_id,
                'name': item,
                'type': file_type,
                'extension': ext if ext else 'no_ext',
                'size': size,
                'formatted_size': format_file_size(size),
                'url': url if url else f"projects/{quote(student_name, safe='')}/{quote(item, safe='/')}",
                'files': None,
                'entry_point': None
            }
            projects.append(project)
    
    return projects

def build_portfolio():
    """Основная функция для сканирования и создания data.js"""
    root_dir = os.path.dirname(os.path.abspath(__file__))
    
    students = {}
    type_counts = defaultdict(int)
    
    print("🔍 Сканирование проектов учеников...")
    print(f"📂 Корневая папка: {root_dir}\n")
    
    try:
        items = os.listdir(root_dir)
    except (OSError, PermissionError) as e:
        print(f"❌ Ошибка доступа к корневой папке: {e}")
        return False
    
    # Обработка папок учеников
    for item in items:
        if should_ignore(item):
            continue
        
        item_path = os.path.join(root_dir, item)
        
        if os.path.isdir(item_path):
            # Это папка ученика
            student_name = item
            projects = scan_student_folder(item_path, student_name)
            
            if projects:
                students[student_name] = {
                    'name': student_name,
                    'projects': projects
                }
                
                for project in projects:
                    type_counts[project['type']] += 1
                
                print(f"✅ {student_name}: {len(projects)} проект(ов)")
    
    # Обработка отдельных HTML-файлов первого уровня
    for item in items:
        if should_ignore(item) or item.endswith(('.py', '.pyc')):
            continue
        
        item_path = os.path.join(root_dir, item)
        
        if os.path.isfile(item_path):
            # Это отдельный файл
            file_type = get_file_type(item)
            
            if file_type == 'web':
                # HTML-файл представляет ученика
                student_name = Path(item).stem  # Имя без расширения
                size = get_file_size(item_path)
                ext = Path(item).suffix.lower()
                
                # Используем только имя файла, без расширения, как имя ученика
                # Но если уже есть папка с таким именем, добавляем расширение
                display_name = student_name
                if display_name in students:
                    display_name = item
                
                project = {
                    'id': display_name.lower().replace(' ', '-'),
                    'name': item,
                    'type': 'web',
                    'extension': ext,
                    'size': size,
                    'formatted_size': format_file_size(size),
                    'url': f"projects/{quote(display_name, safe='')}/{quote(item, safe='/')}",
                    'files': None,
                    'entry_point': item
                }
                
                students[display_name] = {
                    'name': display_name,
                    'projects': [project]
                }
                
                type_counts['web'] += 1
                print(f"✅ {display_name}: 1 проект (HTML-файл)")
    
    # Сортируем учеников и их проекты по алфавиту
    sorted_students = {}
    for student_name in sorted(students.keys(), key=natural_sort_key):
        student = students[student_name]
        student['projects'].sort(key=lambda p: natural_sort_key(p['name']))
        sorted_students[student_name] = student
    
    # Создаём данные для портала
    portfolio_data = {
        'students': sorted_students,
        'stats': {
            'total_students': len(sorted_students),
            'total_projects': sum(len(s['projects']) for s in sorted_students.values()),
            'type_counts': dict(type_counts)
        }
    }
    
    # Выводим статистику
    print("\n" + "="*50)
    print("📊 СТАТИСТИКА")
    print("="*50)
    print(f"👥 Всего учеников: {portfolio_data['stats']['total_students']}")
    print(f"📁 Всего проектов: {portfolio_data['stats']['total_projects']}")
    print("\n📈 По типам проектов:")
    
    type_names = {
        'web': '🌐 Web',
        'python': '🐍 Python',
        'word': '📄 Word',
        'excel': '📊 Excel',
        'powerpoint': '🎯 PowerPoint',
        'pdf': '📕 PDF',
        'image': '🖼️ Image',
        'video': '🎬 Video',
        'audio': '🎵 Audio',
        'archive': '📦 Archive',
        'text': '📝 Text',
        'code': '💻 Code',
        'folder': '📂 Folder',
        'other': '❓ Other'
    }
    
    for type_key in sorted(type_counts.keys()):
        count = type_counts[type_key]
        display_name = type_names.get(type_key, type_key)
        print(f"  {display_name}: {count}")
    
    # Генерируем JavaScript код
    js_code = f"""// Auto-generated by build.py
// Generated at: {__import__('datetime').datetime.now().isoformat()}

window.PORTFOLIO = {json.dumps(portfolio_data, ensure_ascii=False, indent=2)};

console.log('Portfolio data loaded:', window.PORTFOLIO.stats);
"""
    
    # Сохраняем в data.js
    data_js_path = os.path.join(root_dir, 'data.js')
    try:
        with open(data_js_path, 'w', encoding='utf-8') as f:
            f.write(js_code)
        print(f"\n✅ data.js успешно создан!")
        print(f"📍 Путь: {data_js_path}")
        return True
    except (OSError, IOError) as e:
        print(f"\n❌ Ошибка при создании data.js: {e}")
        return False

if __name__ == '__main__':
    success = build_portfolio()
    sys.exit(0 if success else 1)
