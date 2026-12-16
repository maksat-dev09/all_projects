#!/usr/bin/env node
/**
 * Portfolio Platform Builder
 * Автоматически сканирует проекты учеников и создаёт data.js
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Служебные папки и файлы для игнорирования
const IGNORE_DIRS = new Set([
    '__MACOSX', 'DS_Store', 'Thumbs.db', '.git', 'node_modules',
    '__pycache__', '.venv', 'venv', '.idea', '.vscode', '.kiro',
    '.pytest_cache', 'build', 'dist', 'egg-info', '.mypy_cache',
    'alembic', 'logs', 'charity_flask'
]);

const IGNORE_FILES = new Set([
    'Thumbs.db', '.gitignore', '.env', '.DS_Store', 'README.md',
    'requirements.txt', 'package.json', 'package-lock.json',
    'pytest.ini', 'alembic.ini', '.gitattributes'
]);

// Расширения файлов для определения типа проекта
const FILE_TYPES = {
    'web': ['.html', '.htm'],
    'python': ['.py'],
    'word': ['.doc', '.docx'],
    'excel': ['.xls', '.xlsx', '.csv'],
    'powerpoint': ['.ppt', '.pptx'],
    'pdf': ['.pdf'],
    'image': ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp', '.ico'],
    'video': ['.mp4', '.webm', '.mov', '.avi', '.mkv'],
    'audio': ['.mp3', '.wav', '.flac', '.aac', '.ogg'],
    'archive': ['.zip', '.rar', '.7z', '.tar', '.gz'],
    'text': ['.txt', '.md', '.rtf', '.log'],
    'code': ['.js', '.ts', '.tsx', '.jsx', '.css', '.scss', '.less', '.java', '.cpp', '.c',
             '.cs', '.go', '.rs', '.rb', '.php', '.sh', '.pl', '.lua', '.kt', '.pas']
};

function shouldIgnore(name, isDir = false) {
    if (name.startsWith('.')) return true;
    if (IGNORE_FILES.has(name)) return true;
    if (isDir && IGNORE_DIRS.has(name)) return true;
    if (name.endsWith('.tmp')) return true;
    if (name.includes('._')) return true; // Mac OS metadata
    return false;
}

function getFileType(filepath) {
    const ext = path.extname(filepath).toLowerCase();
    for (const [type, exts] of Object.entries(FILE_TYPES)) {
        if (exts.includes(ext)) return type;
    }
    return 'other';
}

function getFileSize(filepath) {
    try {
        return fs.statSync(filepath).size;
    } catch (err) {
        return 0;
    }
}

function formatFileSize(bytes) {
    const units = ['B', 'KB', 'MB', 'GB'];
    let size = bytes;
    let unitIndex = 0;
    
    while (size >= 1024 && unitIndex < units.length - 1) {
        size /= 1024;
        unitIndex++;
    }
    
    if (unitIndex === 0) {
        return `${Math.round(size)} ${units[unitIndex]}`;
    }
    return `${size.toFixed(1)} ${units[unitIndex]}`;
}

function naturalSortKey(text) {
    const str = String(text).toLowerCase();
    return str.replace(/\d+/g, (num) => {
        return String(num).padStart(10, '0');
    });
}

function findIndexHtml(folderPath, maxDepth = 3) {
    function walk(dir, currentDepth) {
        if (currentDepth > maxDepth) return null;
        
        try {
            const files = fs.readdirSync(dir);
            
            for (const file of files) {
                if (shouldIgnore(file)) continue;
                
                const fullPath = path.join(dir, file);
                const stat = fs.statSync(fullPath);
                
                if (file.toLowerCase() === 'index.html' && stat.isFile()) {
                    const relPath = path.relative(folderPath, fullPath);
                    return relPath.replace(/\\/g, '/');  // Normalize to forward slashes
                }
            }
            
            // Recurse into subdirectories
            for (const file of files) {
                if (shouldIgnore(file, true)) continue;
                
                const fullPath = path.join(dir, file);
                const stat = fs.statSync(fullPath);
                
                if (stat.isDirectory()) {
                    const result = walk(fullPath, currentDepth + 1);
                    if (result) return result.replace(/\\/g, '/');  // Normalize to forward slashes
                }
            }
        } catch (err) {
            // ignore
        }
        
        return null;
    }
    
    const indexPath = walk(folderPath, 0);
    if (indexPath) return indexPath;
    
    // Find first HTML file
    function findFirstHtml(dir, currentDepth) {
        if (currentDepth > maxDepth) return null;
        
        try {
            const files = fs.readdirSync(dir).sort();
            
            for (const file of files) {
                if (shouldIgnore(file)) continue;
                
                const fullPath = path.join(dir, file);
                const stat = fs.statSync(fullPath);
                
                if (stat.isFile() && (file.toLowerCase().endsWith('.html') || file.toLowerCase().endsWith('.htm'))) {
                    const relPath = path.relative(folderPath, fullPath);
                    return relPath.replace(/\\/g, '/');  // Normalize to forward slashes
                }
            }
            
            for (const file of files) {
                if (shouldIgnore(file, true)) continue;
                
                const fullPath = path.join(dir, file);
                const stat = fs.statSync(fullPath);
                
                if (stat.isDirectory()) {
                    const result = findFirstHtml(fullPath, currentDepth + 1);
                    if (result) return result.replace(/\\/g, '/');  // Normalize to forward slashes
                }
            }
        } catch (err) {
            // ignore
        }
        
        return null;
    }
    
    return findFirstHtml(folderPath, 0);
}

function scanFolder(folderPath) {
    const files = [];
    let totalSize = 0;
    
    try {
        const items = fs.readdirSync(folderPath);
        
        for (const item of items) {
            if (shouldIgnore(item)) continue;
            
            const itemPath = path.join(folderPath, item);
            const stat = fs.statSync(itemPath);
            
            if (stat.isDirectory()) {
                if (shouldIgnore(item, true)) continue;
                const size = getFolderSize(itemPath);
                totalSize += size;
                
                files.push({
                    name: item,
                    type: 'folder',
                    size: size,
                    formatted_size: formatFileSize(size)
                });
            } else {
                const size = stat.size;
                totalSize += size;
                const fileType = getFileType(item);
                const ext = path.extname(item).toLowerCase();
                
                files.push({
                    name: item,
                    type: fileType,
                    extension: ext || 'no_ext',
                    size: size,
                    formatted_size: formatFileSize(size)
                });
            }
        }
    } catch (err) {
        // ignore
    }
    
    // Sort files
    files.sort((a, b) => naturalSortKey(a.name).localeCompare(naturalSortKey(b.name)));
    
    // Limit to 200
    return [files.slice(0, 200), totalSize];
}

function getFolderSize(folderPath) {
    let total = 0;
    
    try {
        const items = fs.readdirSync(folderPath);
        
        for (const item of items) {
            if (shouldIgnore(item)) continue;
            
            const itemPath = path.join(folderPath, item);
            const stat = fs.statSync(itemPath);
            
            if (stat.isDirectory()) {
                if (shouldIgnore(item, true)) continue;
                total += getFolderSize(itemPath);
            } else {
                total += stat.size;
            }
        }
    } catch (err) {
        // ignore
    }
    
    return total;
}

function scanStudentFolder(studentPath, studentName) {
    const projects = [];
    
    try {
        let items = fs.readdirSync(studentPath);
        items = items.filter(item => !shouldIgnore(item));
        
        // Check for ZIP wrapper
        const dirs = items.filter(item => {
            if (shouldIgnore(item, true)) return false;
            return fs.statSync(path.join(studentPath, item)).isDirectory();
        });
        
        const files = items.filter(item => {
            if (shouldIgnore(item)) return false;
            return fs.statSync(path.join(studentPath, item)).isFile();
        });
        
        if (dirs.length === 1 && files.length === 0) {
            const wrapperPath = path.join(studentPath, dirs[0]);
            try {
                const wrapperItems = fs.readdirSync(wrapperPath);
                if (wrapperItems.length > 0) {
                    studentPath = wrapperPath;
                    items = wrapperItems.filter(item => !shouldIgnore(item));
                }
            } catch (err) {
                // ignore
            }
        }
        
        // Scan items - find the first valid project
        let foundProject = false;
        
        // First pass - look for Web projects
        for (let idx = 0; idx < items.length; idx++) {
            if (foundProject) break;
            
            const item = items[idx];
            const itemPath = path.join(studentPath, item);
            const stat = fs.statSync(itemPath);
            
            if (shouldIgnore(item)) continue;
            
            if (stat.isDirectory()) {
                const htmlFile = findIndexHtml(itemPath);
                
                if (htmlFile) {
                    // Found a web project - this is the main project
                    foundProject = true;
                    
                    // Normalize path separators to forward slashes
                    const normalizedHtmlFile = htmlFile.replace(/\\/g, '/');
                    // Create proper URL with folder name and file path - don't double encode
                    const url = `${studentName}/${item}/${normalizedHtmlFile}`;
                    
                    const size = getFolderSize(itemPath);
                    
                    // Check if this student has a deployed URL
                    let externalUrl = null;
                    if (studentName === 'Алиханов Жылдызбек') {
                        externalUrl = 'https://cheery-froyo-d8e957.netlify.app';
                    } else if (studentName === 'Калысбекова Перизат') {
                        externalUrl = 'https://chubaka-iota.vercel.app';
                    } else if (studentName === 'Турусбекова Наргиза') {
                        externalUrl = 'https://xcjpihu5rzwwh42edaunkc.streamlit.app/';
                    } else if (studentName === 'Жаркынбаева Айдана') {
                        externalUrl = 'https://eco-steel-phi.vercel.app/';
                    }
                    // All other web projects are local - no deployed URLs
                    
                    projects.push({
                        id: `${studentName.toLowerCase().replace(/\s+/g, '-')}-main`,
                        name: studentName,
                        type: 'web',
                        extension: '.html',
                        size: size,
                        formatted_size: formatFileSize(size),
                        url: externalUrl || url,  // Use external URL if available
                        external: !!externalUrl,  // Mark as external
                        files: null,
                        entry_point: normalizedHtmlFile  // Store normalized path with slashes
                    });
                    break;
                }
            } else if (stat.isFile()) {
                // Individual file - check if it's web
                const fileType = getFileType(item);
                
                if (fileType === 'web') {
                    foundProject = true;
                    const size = stat.size;
                    const ext = path.extname(item).toLowerCase();
                    
                    // Check if this student has a deployed URL
                    let externalUrl = null;
                    if (studentName === 'Алиханов Жылдызбек') {
                        externalUrl = 'https://cheery-froyo-d8e957.netlify.app';
                    } else if (studentName === 'Калысбекова Перизат') {
                        externalUrl = 'https://chubaka-iota.vercel.app';
                    } else if (studentName === 'Турусбекова Наргиза') {
                        externalUrl = 'https://xcjpihu5rzwwh42edaunkc.streamlit.app/';
                    } else if (studentName === 'Жаркынбаева Айдана') {
                        externalUrl = 'https://eco-steel-phi.vercel.app/';
                    }
                    // All other web projects are local - no deployed URLs
                    
                    projects.push({
                        id: `${studentName.toLowerCase().replace(/\s+/g, '-')}-main`,
                        name: studentName,
                        type: 'web',
                        extension: ext,
                        size: size,
                        formatted_size: formatFileSize(size),
                        url: externalUrl || `${studentName}/${item}`,
                        external: !!externalUrl,
                        files: null,
                        entry_point: item
                    });
                    break;
                }
            }
        }
        
        // Second pass - if no web project found, look for other types
        if (!foundProject) {
            for (let idx = 0; idx < items.length; idx++) {
                if (foundProject) break;
                
                const item = items[idx];
                const itemPath = path.join(studentPath, item);
                const stat = fs.statSync(itemPath);
                
                if (shouldIgnore(item)) continue;
                
                if (stat.isDirectory()) {
                    const size = getFolderSize(itemPath);
                    const [folderFiles] = scanFolder(itemPath);
                    
                    projects.push({
                        id: `${studentName.toLowerCase().replace(/\s+/g, '-')}-main`,
                        name: studentName,
                        type: 'folder',
                        extension: 'folder',
                        size: size,
                        formatted_size: formatFileSize(size),
                        url: null,
                        files: folderFiles,
                        entry_point: null
                    });
                    foundProject = true;
                    break;
                } else if (stat.isFile()) {
                    const fileType = getFileType(item);
                    const size = stat.size;
                    const ext = path.extname(item).toLowerCase();
                    
                    if (fileType !== 'other') {
                        projects.push({
                            id: `${studentName.toLowerCase().replace(/\s+/g, '-')}-main`,
                            name: studentName,
                            type: fileType,
                            extension: ext,
                            size: size,
                            formatted_size: formatFileSize(size),
                            url: `${studentName}/${encodeURIComponent(item)}`,
                            files: null,
                            entry_point: item
                        });
                        foundProject = true;
                        break;
                    }
                }
            }
        }
    } catch (err) {
        // ignore
    }
    
    return projects;
}

function buildPortfolio() {
    const rootDir = __dirname;
    const students = {};
    const typeCounts = {};
    
    console.log('🔍 Сканирование проектов учеников...');
    console.log(`📂 Корневая папка: ${rootDir}\n`);
    
    try {
        const items = fs.readdirSync(rootDir);
        
        // Scan directories
        for (const item of items) {
            if (shouldIgnore(item)) continue;
            
            const itemPath = path.join(rootDir, item);
            const stat = fs.statSync(itemPath);
            
            if (stat.isDirectory()) {
                const studentName = item;
                const projects = scanStudentFolder(itemPath, studentName);
                
                if (projects.length > 0) {
                    students[studentName] = {
                        name: studentName,
                        projects: projects
                    };
                    
                    for (const project of projects) {
                        typeCounts[project.type] = (typeCounts[project.type] || 0) + 1;
                    }
                    
                    console.log(`✅ ${studentName}: ${projects.length} проект(ов)`);
                }
            }
        }
        
        // Scan individual HTML files
        for (const item of items) {
            if (shouldIgnore(item)) continue;
            
            // Skip index.html - it's the portfolio itself
            if (item.toLowerCase() === 'index.html') continue;
            
            const itemPath = path.join(rootDir, item);
            const stat = fs.statSync(itemPath);
            
            if (stat.isFile()) {
                const fileType = getFileType(item);
                
                if (fileType === 'web') {
                    const studentName = path.parse(item).name;
                    const size = stat.size;
                    const ext = path.extname(item).toLowerCase();
                    
                    const displayName = students[studentName] ? item : studentName;
                    
                    const project = {
                        id: displayName.toLowerCase().replace(/\s+/g, '-'),
                        name: item,
                        type: 'web',
                        extension: ext,
                        size: size,
                        formatted_size: formatFileSize(size),
                        url: encodeURIComponent(item),  // No folder prefix for root-level files
                        external: false,
                        files: null,
                        entry_point: item
                    };
                    
                    students[displayName] = {
                        name: displayName,
                        projects: [project]
                    };
                    
                    typeCounts['web'] = (typeCounts['web'] || 0) + 1;
                    console.log(`✅ ${displayName}: 1 проект (HTML-файл)`);
                }
            }
        }
        
    } catch (err) {
        console.error(`❌ Ошибка: ${err.message}`);
        return false;
    }
    
    // Sort students
    const sortedStudents = {};
    Object.keys(students).sort((a, b) => {
        return naturalSortKey(a).localeCompare(naturalSortKey(b));
    }).forEach(key => {
        const student = students[key];
        student.projects.sort((a, b) => {
            return naturalSortKey(a.name).localeCompare(naturalSortKey(b.name));
        });
        sortedStudents[key] = student;
    });
    
    // Fix known problematic project URLs
    if (sortedStudents['Каримов.Мухаммадазиз']) {
        const karimovProject = sortedStudents['Каримов.Мухаммадазиз'].projects[0];
        if (karimovProject && karimovProject.url.includes('404.html')) {
            karimovProject.url = 'Каримов.Мухаммадазиз/templates/home.html';
            karimovProject.entry_point = 'home.html';
        }
    }
    
    // Add external URL for Жаркынбаева Айдана (convert from Vite to deployed web)
    if (sortedStudents['Жаркынбаева Айдана']) {
        const aidanaProject = sortedStudents['Жаркынбаева Айдана'].projects[0];
        if (aidanaProject) {
            aidanaProject.url = 'https://eco-steel-phi.vercel.app/';
            aidanaProject.external = true;
        }
    }
    
    // Add external URL for Турусбекова Наргиза (convert from Python app.py to web)
    if (sortedStudents['Турусбекова Наргиза']) {
        const turusibekProject = sortedStudents['Турусбекова Наргиза'].projects[0];
        if (turusibekProject) {
            turusibekProject.url = 'https://xcjpihu5rzwwh42edaunkc.streamlit.app/';
            turusibekProject.external = true;
            turusibekProject.type = 'web';
            typeCounts['python'] = (typeCounts['python'] || 1) - 1;
            typeCounts['web'] = (typeCounts['web'] || 0) + 1;
        }
    }
    
    // Add external URL for Калысбекова Перизат if not found
    if (!sortedStudents['Калысбекова Перизат']) {
        sortedStudents['Калысбекова Перизат'] = {
            name: 'Калысбекова Перизат',
            projects: [
                {
                    id: 'калысбекова-перизат-main',
                    name: 'Калысбекова Перизат',
                    type: 'web',
                    extension: '.html',
                    size: 0,
                    formatted_size: 'External',
                    url: 'https://chubaka-iota.vercel.app',
                    external: true,
                    files: null,
                    entry_point: 'index.html'
                }
            ]
        };
        typeCounts['web'] = (typeCounts['web'] || 0) + 1;
    }
    
    // Add new student: Юлдашев Максадбек
    if (!sortedStudents['Юлдашев Максадбек']) {
        sortedStudents['Юлдашев Максадбек'] = {
            name: 'Юлдашев Максадбек',
            projects: [
                {
                    id: 'юлдашев-максадбек-main',
                    name: 'Юлдашев Максадбек',
                    type: 'web',
                    extension: '.html',
                    size: 0,
                    formatted_size: 'External',
                    url: 'https://teach-python.vercel.app/',
                    external: true,
                    files: null,
                    entry_point: 'index.html'
                }
            ]
        };
        typeCounts['web'] = (typeCounts['web'] || 0) + 1;
    }
    
    // Create portfolio data
    const portfolioData = {
        students: sortedStudents,
        stats: {
            total_students: Object.keys(sortedStudents).length,
            total_projects: Object.values(sortedStudents).reduce((sum, s) => sum + s.projects.length, 0),
            type_counts: typeCounts
        }
    };
    
    // Print statistics
    console.log('\n' + '='.repeat(50));
    console.log('📊 СТАТИСТИКА');
    console.log('='.repeat(50));
    console.log(`👥 Всего учеников: ${portfolioData.stats.total_students}`);
    console.log(`📁 Всего проектов: ${portfolioData.stats.total_projects}`);
    console.log('\n📈 По типам проектов:');
    
    const typeNames = {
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
    };
    
    for (const type of Object.keys(typeCounts).sort()) {
        const count = typeCounts[type];
        const displayName = typeNames[type] || type;
        console.log(`  ${displayName}: ${count}`);
    }
    
    // Generate JavaScript code
    const jsCode = `// Auto-generated by build.js
// Generated at: ${new Date().toISOString()}

window.PORTFOLIO = ${JSON.stringify(portfolioData, null, 2)};

console.log('Portfolio data loaded:', window.PORTFOLIO.stats);
`;
    
    // Save data.js
    const dataJsPath = path.join(rootDir, 'data.js');
    try {
        fs.writeFileSync(dataJsPath, jsCode, 'utf-8');
        console.log('\n✅ data.js успешно создан!');
        console.log(`📍 Путь: ${dataJsPath}`);
        return true;
    } catch (err) {
        console.error(`❌ Ошибка при создании data.js: ${err.message}`);
        return false;
    }
}

// Run builder
const success = buildPortfolio();
process.exit(success ? 0 : 1);
