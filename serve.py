#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Portfolio Platform Server
Запускает локальный HTTP-сервер на порту 8000-8010
"""

import os
import sys
import socket
import webbrowser
import time
from http.server import HTTPServer, SimpleHTTPRequestHandler
from pathlib import Path

class PortfolioHTTPHandler(SimpleHTTPRequestHandler):
    """Кастомный обработчик для правильной работы с кириллицей и MIME-типами"""
    
    def end_headers(self):
        """Добавляет CORS и кэширование заголовков"""
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS')
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()
    
    def do_GET(self):
        """Обработка GET запросов"""
        # Поддержка CORS
        if self.path == '/' or self.path == '/index.html':
            self.send_response(200)
            self.send_header('Content-type', 'text/html; charset=utf-8')
            self.end_headers()
            with open('index.html', 'rb') as f:
                self.wfile.write(f.read())
            return
        
        # Определяем MIME-тип для различных файлов
        if self.path.endswith('.js'):
            self.send_response(200)
            self.send_header('Content-type', 'application/javascript; charset=utf-8')
            self.end_headers()
            path = self.translate_path(self.path)
            with open(path, 'rb') as f:
                self.wfile.write(f.read())
            return
        
        if self.path.endswith('.css'):
            self.send_response(200)
            self.send_header('Content-type', 'text/css; charset=utf-8')
            self.end_headers()
            path = self.translate_path(self.path)
            with open(path, 'rb') as f:
                self.wfile.write(f.read())
            return
        
        if self.path.endswith('.json'):
            self.send_response(200)
            self.send_header('Content-type', 'application/json; charset=utf-8')
            self.end_headers()
            path = self.translate_path(self.path)
            with open(path, 'rb') as f:
                self.wfile.write(f.read())
            return
        
        # Стандартная обработка для остальных файлов
        super().do_GET()
    
    def log_message(self, format, *args):
        """Кастомное логирование"""
        # Скрываем лишние логи
        if '/' in format and args:
            return
        super().log_message(format, *args)

def find_free_port(start_port=8000, end_port=8010):
    """Находит свободный порт в диапазоне"""
    for port in range(start_port, end_port + 1):
        try:
            sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            sock.bind(('localhost', port))
            sock.close()
            return port
        except OSError:
            continue
    return None

def start_server():
    """Запускает сервер"""
    # Переходим в папку с index.html
    root_dir = os.path.dirname(os.path.abspath(__file__))
    os.chdir(root_dir)
    
    # Проверяем наличие index.html
    if not os.path.exists('index.html'):
        print("❌ Ошибка: index.html не найден!")
        print(f"📍 Текущая директория: {root_dir}")
        return False
    
    # Проверяем наличие data.js
    if not os.path.exists('data.js'):
        print("⚠️  Внимание: data.js не найден!")
        print("🔄 Пожалуйста, сначала запустите: python build.py")
        return False
    
    # Находим свободный порт
    port = find_free_port()
    if port is None:
        print("❌ Ошибка: не удалось найти свободный порт (8000-8010)")
        return False
    
    # Создаём HTTP сервер
    server_address = ('localhost', port)
    httpd = HTTPServer(server_address, PortfolioHTTPHandler)
    
    url = f"http://localhost:{port}"
    
    print("="*60)
    print("🚀 PORTFOLIO SERVER STARTED")
    print("="*60)
    print(f"📍 URL: {url}")
    print(f"📂 Directory: {root_dir}")
    print(f"🔌 Port: {port}")
    print("\n💡 Для остановки нажмите Ctrl+C\n")
    
    # Открываем браузер
    try:
        # Даём серверу немного времени на запуск
        time.sleep(0.5)
        webbrowser.open(url)
        print("🌐 Браузер открывается...\n")
    except Exception as e:
        print(f"⚠️  Не удалось открыть браузер: {e}")
        print(f"   Откройте вручную: {url}\n")
    
    # Запускаем сервер
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n\n✅ Сервер остановлен")
        httpd.server_close()
        return True

if __name__ == '__main__':
    success = start_server()
    sys.exit(0 if success else 1)
