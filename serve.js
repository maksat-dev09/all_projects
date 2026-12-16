#!/usr/bin/env node
/**
 * Portfolio Platform Server
 * Запускает локальный HTTP-сервер на порту 8000-8010
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.pdf': 'application/pdf',
    '.txt': 'text/plain; charset=utf-8',
    '.md': 'text/markdown; charset=utf-8',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.otf': 'font/otf',
    '.eot': 'application/vnd.ms-fontobject'
};

function getMimeType(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    return MIME_TYPES[ext] || 'application/octet-stream';
}

function findFreePort(startPort = 8000, endPort = 8010) {
    return new Promise((resolve) => {
        const tryPort = (port) => {
            if (port > endPort) {
                resolve(null);
                return;
            }

            const server = http.createServer();
            server.once('error', () => {
                tryPort(port + 1);
            });
            server.once('listening', () => {
                server.close();
                resolve(port);
            });
            server.listen(port, 'localhost');
        };

        tryPort(startPort);
    });
}

function createServer() {
    return http.createServer((req, res) => {
        // Add CORS headers
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');

        // Parse URL
        let urlPath = req.url;
        if (urlPath === '/') {
            urlPath = '/index.html';
        }

        // Decode URL to handle Cyrillic and special characters
        try {
            urlPath = decodeURIComponent(urlPath);
        } catch (e) {
            // If decoding fails, use as-is
        }

        // Normalize path
        const normalizedPath = path.normalize(urlPath);
        if (normalizedPath.startsWith('..')) {
            res.writeHead(403, { 'Content-Type': 'text/plain' });
            res.end('Forbidden');
            return;
        }

        // Build file path - support both forward slashes (from URL) and Windows paths
        let filePath = path.join(__dirname, normalizedPath);

        // Double-check: on Windows, path.join might create backslashes, 
        // but that's okay - the filesystem will handle it
        
        // Check if file exists
        fs.stat(filePath, (err, stats) => {
            if (err) {
                // Try index.html for directories
                if (normalizedPath.endsWith('/') || normalizedPath.endsWith(path.sep) || !path.extname(normalizedPath)) {
                    const indexPath = path.join(filePath, 'index.html');
                    fs.stat(indexPath, (indexErr, indexStats) => {
                        if (indexErr) {
                            console.error(`Not found: ${filePath}`);
                            res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
                            res.end('<h1>404 Not Found</h1>');
                            return;
                        }

                        serveFile(indexPath, res);
                    });
                } else {
                    console.error(`Not found: ${filePath}`);
                    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
                    res.end('<h1>404 Not Found</h1>');
                }
                return;
            }

            if (stats.isDirectory()) {
                const indexPath = path.join(filePath, 'index.html');
                fs.stat(indexPath, (indexErr) => {
                    if (!indexErr) {
                        serveFile(indexPath, res);
                    } else {
                        res.writeHead(403, { 'Content-Type': 'text/plain' });
                        res.end('Forbidden');
                    }
                });
            } else {
                serveFile(filePath, res);
            }
        });
    });
}

function serveFile(filePath, res) {
    fs.readFile(filePath, (err, data) => {
        if (err) {
            res.writeHead(500, { 'Content-Type': 'text/plain' });
            res.end('Internal Server Error');
            return;
        }

        const mimeType = getMimeType(filePath);
        res.writeHead(200, { 'Content-Type': mimeType });
        res.end(data);
    });
}

async function startServer() {
    const rootDir = __dirname;

    // Check index.html
    if (!fs.existsSync(path.join(rootDir, 'index.html'))) {
        console.error('❌ Ошибка: index.html не найден!');
        console.error(`📍 Текущая директория: ${rootDir}`);
        process.exit(1);
    }

    // Check data.js
    if (!fs.existsSync(path.join(rootDir, 'data.js'))) {
        console.error('⚠️  Внимание: data.js не найден!');
        console.error('🔄 Пожалуйста, сначала запустите: node build.js');
        process.exit(1);
    }

    // Find free port
    const port = await findFreePort();
    if (!port) {
        console.error('❌ Ошибка: не удалось найти свободный порт (8000-8010)');
        process.exit(1);
    }

    // Create server
    const server = createServer();

    // Start server
    server.listen(port, 'localhost', () => {
        const url = `http://localhost:${port}`;

        console.log('═'.repeat(60));
        console.log('🚀 PORTFOLIO SERVER STARTED');
        console.log('═'.repeat(60));
        console.log(`📍 URL: ${url}`);
        console.log(`📂 Directory: ${rootDir}`);
        console.log(`🔌 Port: ${port}`);
        console.log('\n💡 Для остановки нажмите Ctrl+C\n');

        // Open browser
        try {
            setTimeout(() => {
                const url = `http://localhost:${port}`;
                
                // Try different methods to open browser
                const isWindows = process.platform === 'win32';
                const isMac = process.platform === 'darwin';
                const isLinux = process.platform === 'linux';

                if (isWindows) {
                    spawn('cmd', ['/c', `start ${url}`]);
                } else if (isMac) {
                    spawn('open', [url]);
                } else if (isLinux) {
                    spawn('xdg-open', [url]);
                }
            }, 500);
        } catch (err) {
            console.log(`⚠️  Не удалось открыть браузер: ${err.message}`);
            console.log(`   Откройте вручную: http://localhost:${port}`);
        }
    });

    // Handle Ctrl+C
    process.on('SIGINT', () => {
        console.log('\n\n✅ Сервер остановлен');
        server.close();
        process.exit(0);
    });
}

// Start server
startServer().catch(err => {
    console.error('❌ Ошибка:', err.message);
    process.exit(1);
});
