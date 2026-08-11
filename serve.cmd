@echo off
REM Run the tailor locally over http instead of opening index.html from disk.
REM Double-click this file; close the window to stop it.
cd /d "%~dp0"
start "" http://127.0.0.1:8080/
node -e "const h=require('http'),f=require('fs'),p=require('path');const root=process.cwd();h.createServer((q,s)=>{const u=decodeURIComponent(q.url.split('?')[0]);if(u!=='/'&&u!=='/index.html'){s.writeHead(404);return s.end('not found');}f.readFile(p.join(root,'index.html'),(e,b)=>{if(e){s.writeHead(500);return s.end('index.html missing');}s.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});s.end(b);});}).listen(8080,'127.0.0.1',()=>console.log('Resume Tailor is running at http://127.0.0.1:8080/\r\nClose this window to stop it.'))"
pause
